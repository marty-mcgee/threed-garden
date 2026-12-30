'use client';

import { TerrainLevelMaterial, TerrainSurfaceMaterial, type TerrainLighting } from './TerrainLevelMaterial';
import { TerrainDisplay } from '@/components/threed/terrains/TerrainDisplay';

import { useEffect, useMemo } from 'react';
import { TrimeshCollider, RigidBody } from '@react-three/rapier';
import * as THREE from 'three';
import { sculptedSiteGrid, terrainElevationColor } from '@/libraries/services/threed/terrains/terrain-core';
import type { ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';
import type { DesignDocument } from '@/libraries/services/threed/design/document';

interface Props {
  detailed?: boolean;
  sky?: THREE.Texture | null;
  architecture?: DesignDocument;
  visibleLevelId?: string | string[];
  shadowStrength?: number;
  surface: ProjectTerrainSurface;
  lighting: TerrainLighting;

  metersPerSceneUnit: number;
  groundSize: number;
  centerX: number;
  centerZ: number;
  onHover?: (position: { x: number; y: number; z: number }) => void;
  onLeave?: () => void;
  onClick?: (position: { x: number; y: number; z: number }) => void;
}

function terrainBuffers(surface: ProjectTerrainSurface, metersPerSceneUnit: number) {
    const { definition } = surface;
    const edge = definition.mapEdges;
    const placement = edge?.original ?? surface.placement;
    const angle = placement.rotationYDeg * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const unit = placement.scale / metersPerSceneUnit;
    const grid = sculptedSiteGrid(definition);
    if (grid) {
      const vertices = new Float32Array(grid.positions.length);
      const heights = new Float32Array(grid.positions.length / 3);
      for (let i = 0; i < vertices.length; i += 3) {
        const x = grid.positions[i] * unit;
        const z = grid.positions[i + 2] * unit;
        vertices[i] = placement.centerXM / metersPerSceneUnit + cos * x + sin * z;
        vertices[i + 1] = grid.positions[i + 1] * unit;
        vertices[i + 2] = placement.centerZM / metersPerSceneUnit - sin * x + cos * z;
        heights[i / 3] = grid.positions[i + 1];
      }
      return {
        vertices,
        heights,
        indices: new Uint32Array(grid.indices),
      };
    }
    const count = definition.columns * definition.rows;
    const vertices = new Float32Array((count + (edge ? 4 : 0)) * 3);
    const indices = new Uint32Array((definition.columns - 1) * (definition.rows - 1) * 6 + (edge ? 24 : 0));
    for (let row = 0; row < definition.rows; row++) {
      for (let column = 0; column < definition.columns; column++) {
        const i = row * definition.columns + column;
        const x = (column / (definition.columns - 1) - .5) * (edge?.width ?? definition.widthM) * unit;
        const z = (row / (definition.rows - 1) - .5) * (edge?.length ?? definition.lengthM) * unit;
        vertices[i * 3] = placement.centerXM / metersPerSceneUnit + cos * x + sin * z;
        vertices[i * 3 + 1] = definition.heightsM[i] * unit;
        vertices[i * 3 + 2] = placement.centerZM / metersPerSceneUnit - sin * x + cos * z;
      }
    }
    let index = 0;
    for (let row = 0; row < definition.rows - 1; row++) {
      for (let column = 0; column < definition.columns - 1; column++) {
        const a = row * definition.columns + column;
        const b = a + 1;
        const c = a + definition.columns;
        const d = c + 1;
        indices.set([a, c, b, b, c, d], index);
        index += 6;
      }
    }
    if (edge) {
      const angle = surface.placement.rotationYDeg * Math.PI / 180;
      const hx = definition.widthM * unit / 2;
      const hz = definition.lengthM * unit / 2;
      const outer = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([x, z], i) => {
        const v = (count + i) * 3;
        vertices[v] = surface.placement.centerXM / metersPerSceneUnit + Math.cos(angle) * x + Math.sin(angle) * z;
        vertices[v + 2] = surface.placement.centerZM / metersPerSceneUnit - Math.sin(angle) * x + Math.cos(angle) * z;
        return new THREE.Vector2(vertices[v], vertices[v + 2]);
      });
      const corners = [0, definition.columns - 1, count - 1, count - definition.columns];
      const inner = corners.map(i => new THREE.Vector2(vertices[i * 3], vertices[i * 3 + 2]));
      const vertex = (i: number) => i < 4 ? count + i : corners[i - 4];
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(outer, [inner])) {
        indices.set([vertex(a), vertex(c), vertex(b)], index);
        index += 3;
      }
    }
    const heights = new Float32Array(vertices.length / 3);
    heights.set(definition.heightsM);
    return {
      vertices,
      heights,
      indices,
    };
}

export function buildTerrainGeometry(surface: ProjectTerrainSurface, metersPerSceneUnit: number) {
    const { definition } = surface;
    const { vertices, indices, heights } = terrainBuffers(surface, metersPerSceneUnit);
    const mesh = new THREE.BufferGeometry();
    mesh.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
    mesh.setIndex(new THREE.BufferAttribute(indices, 1));
    mesh.setAttribute('terrainHeight', new THREE.BufferAttribute(heights, 1));
    if (definition.appearance.elevationColors) {
      const colors = new Float32Array(vertices.length);
      const color = new THREE.Color();
      heights.forEach((height, index) => {
        color.set(terrainElevationColor(definition.appearance.elevationColors!, height, definition.appearance.color));
        color.toArray(colors, index * 3);
      });
      mesh.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    }
    mesh.computeVertexNormals();
    return { mesh, vertices, indices };
}

// Join the signed rim to the flat support outside the site. The closure belongs
// only to the physics ring, never to the visible surface or the placement rays.
export function closeTerrainBoundary(
  definition: ProjectTerrainSurface['definition'],
  surface: Float32Array,
  support: { vertices: Float32Array; indices: Uint32Array },
) {
  const { columns, rows, mapEdges } = definition;
  const rim: number[] = [];
  if (mapEdges) {
    const grid = sculptedSiteGrid(definition);
    if (!grid) return support; // The unsculpted map extension has a flat rim.
    // Classify in the map frame before the Scene's Float32 conversion. The
    // clipped rectangle is convex, so angular order gives adjacent stations.
    const { cos, sin, offsetX, offsetZ } = mapEdges;
    const stations: { index: number; angle: number }[] = [];
    for (let i = 0; i < grid.positions.length; i += 3) {
      const x = cos * grid.positions[i] + sin * grid.positions[i + 2] + offsetX;
      const z = -sin * grid.positions[i] + cos * grid.positions[i + 2] + offsetZ;
      if (Math.abs(Math.abs(x) - definition.widthM / 2) < 1e-8
        || Math.abs(Math.abs(z) - definition.lengthM / 2) < 1e-8) {
        stations.push({
          index: i,
          angle: Math.atan2(z, x),
        });
      }
    }
    stations.sort((a, b) => b.angle - a.angle);
    for (const station of stations) rim.push(station.index);
  } else {
    for (let row = 0; row < rows - 1; row++) rim.push(3 * row * columns);
    for (let col = 0; col < columns - 1; col++) rim.push(3 * ((rows - 1) * columns + col));
    for (let row = rows - 1; row > 0; row--) rim.push(3 * ((row + 1) * columns - 1));
    for (let col = columns - 1; col > 0; col--) rim.push(3 * col);
  }
  if (!rim.some(i => surface[i + 1] !== 0)) return support;

  const vertices = Array.from(support.vertices);
  const indices = Array.from(support.indices);
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i];
    const b = rim[(i + 1) % rim.length];
    const ay = surface[a + 1];
    const by = surface[b + 1];
    if (ay === 0 && by === 0) continue;
    const ax = surface[a];
    const az = surface[a + 2];
    const bx = surface[b];
    const bz = surface[b + 2];
    if (ax === bx && az === bz) continue;
    const base = vertices.length / 3;
    vertices.push(ax, ay, az, ax, 0, az, bx, by, bz, bx, 0, bz);
    if (ay * by < 0) {
      // A segment crossing zero needs two triangles meeting at the crossing.
      // A quad would fold over itself and leave part of the seam uncovered.
      const t = ay / (ay - by);
      vertices.push(ax + (bx - ax) * t, 0, az + (bz - az) * t);
      indices.push(base, base + 1, base + 4, base + 2, base + 4, base + 3);
    } else {
      if (ay !== 0) indices.push(base, base + 1, base + 2);
      if (by !== 0) indices.push(base + 2, base + 1, base + 3);
    }
  }
  return {
    vertices: new Float32Array(vertices),
    indices: new Uint32Array(indices),
  };
}

export function ProjectTerrainGround({ surface, lighting, metersPerSceneUnit, groundSize, centerX, centerZ, onHover, onLeave, onClick, detailed, sky, architecture, visibleLevelId, shadowStrength }: Props) {
  const definition = surface.definition;
  const geometry = useMemo(() => buildTerrainGeometry(surface, metersPerSceneUnit), [surface, metersPerSceneUnit]);

  const outside = useMemo(() => {
    const { definition, placement } = surface;
    const angle = placement.rotationYDeg * Math.PI / 180;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const halfX = definition.widthM * placement.scale / (2 * metersPerSceneUnit);
    const halfZ = definition.lengthM * placement.scale / (2 * metersPerSceneUnit);
    const originX = placement.centerXM / metersPerSceneUnit;
    const originZ = placement.centerZM / metersPerSceneUnit;
    const inner = [[-halfX, -halfZ], [halfX, -halfZ], [halfX, halfZ], [-halfX, halfZ]]
      .map(([x, z]) => [originX + cos * x + sin * z, originZ - sin * x + cos * z]);
    const edge = Math.hypot(halfX, halfZ);
    const extent = Math.max(
      groundSize,
      (Math.abs(originX - centerX) + edge) * 2 + 2,
      (Math.abs(originZ - centerZ) + edge) * 2 + 2,
    );
    const outer = [
      [centerX - extent / 2, centerZ - extent / 2],
      [centerX + extent / 2, centerZ - extent / 2],
      [centerX + extent / 2, centerZ + extent / 2],
      [centerX - extent / 2, centerZ + extent / 2],
    ];
    const shape = new THREE.Shape();
    shape.moveTo(outer[0][0], outer[0][1]);
    for (const [x, z] of outer.slice(1)) shape.lineTo(x, z);
    shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(inner[0][0], inner[0][1]);
    for (const [x, z] of inner.slice(1)) hole.lineTo(x, z);
    hole.closePath();
    shape.holes.push(hole);
    const ring = new THREE.ShapeGeometry(shape);
    const positions = ring.getAttribute('position');
    const vertices = new Float32Array(positions.count * 3);
    for (let i = 0; i < positions.count; i++) {
      vertices[i * 3] = positions.getX(i);
      vertices[i * 3 + 2] = positions.getY(i);
    }
    const sourceIndices = ring.getIndex()!.array;
    const indices = new Uint32Array(sourceIndices.length);
    for (let i = 0; i < sourceIndices.length; i += 3) {
      indices[i] = sourceIndices[i];
      indices[i + 1] = sourceIndices[i + 2];
      indices[i + 2] = sourceIndices[i + 1];
    }
    ring.dispose();
    // Physics support only. The assigned Terrain defines the visible and pickable footprint.
    return closeTerrainBoundary(definition, geometry.vertices, {
      vertices,
      indices,
    });
  }, [surface, geometry.vertices, metersPerSceneUnit, groundSize, centerX, centerZ]);

  useEffect(() => () => geometry.mesh.dispose(), [geometry]);


  return <>
    <group position={[surface.placement.centerXM / metersPerSceneUnit, 0, surface.placement.centerZM / metersPerSceneUnit]} rotation={[0, surface.placement.rotationYDeg * Math.PI / 180, 0]} scale={surface.placement.scale / metersPerSceneUnit}>
      <TerrainDisplay definition={definition}
        blockMaterial={<TerrainSurfaceMaterial lighting={lighting} />}
        waterMaterial={<TerrainSurfaceMaterial lighting={lighting} color={definition.appearance.elevationColors?.waterColor} roughness={0.5} />}
      />
    </group>
    <RigidBody type="fixed" colliders={false}>
      <TrimeshCollider args={[outside.vertices, outside.indices]} />
      <TrimeshCollider args={[geometry.vertices, geometry.indices]} />
    </RigidBody>
    <mesh geometry={geometry.mesh} receiveShadow castShadow
      onPointerMove={event => onHover?.({ x: event.point.x, y: event.point.y, z: event.point.z })}
      onPointerLeave={onLeave}
      onClick={event => {
        if (!onClick) return;
        event.stopPropagation();
        onClick({ x: event.point.x, y: event.point.y, z: event.point.z });
      }}>
      <TerrainLevelMaterial appearance={definition.appearance} lighting={lighting}
        surface={detailed ? surface : undefined} metersPerSceneUnit={metersPerSceneUnit}
        sky={sky} architecture={architecture} visibleLevelId={visibleLevelId} shadowStrength={shadowStrength} />
    </mesh>
  </>;
}
