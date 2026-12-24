'use client';

import { useEffect, useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { TerrainDrawing } from '@/libraries/services/threed/terrains/terrain-core';

interface Props {
  geometry: THREE.BufferGeometry;
  start: { xM: number; zM: number };
  end: { xM: number; zM: number };
  radiusM: number;
  feather: number;
  squareEnds: boolean;
  outline?: TerrainDrawing['outline'];
  perimeterSides?: boolean[];
  depthTest: boolean;
}

// buildTerrainGeometry has already placed every triangle in the drawing's
// reference frame. Interpolate X/Z on those same triangles, including the rim.
const vertexShader = `
  varying vec2 pointM;

  void main() {
    pointM = position.xz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = `
  varying vec2 pointM;
  uniform vec2 startM;
  uniform vec2 endM;
  uniform float radiusM;
  uniform float feather;
  uniform bool squareEnds;
  uniform int outlineCount;
  uniform vec2 outlinePoints[16];
  uniform float perimeterSides[16];

  // Signed distance to the whole outline and distance to the sides that
  // feather. Work in metres so the blend stays uniform on diagonal edges.
  vec2 outlineClearance(vec2 p, vec2 dimensions) {
    bool inside = false;
    float nearestSq = 1e20;
    float sideSq = 1e20;
    vec2 a = outlinePoints[outlineCount - 1] * dimensions;
    for (int i = 0; i < 16; i++) {
      if (i >= outlineCount) break;
      vec2 b = outlinePoints[i] * dimensions;
      vec2 edge = b - a;
      vec2 delta = p - a;
      // Count crossings of a horizontal ray, including just one end of each edge.
      if ((a.y > p.y) != (b.y > p.y) && delta.x < edge.x * delta.y / edge.y) {
        inside = !inside;
      }
      float t = clamp(dot(delta, edge) / max(dot(edge, edge), 1e-15), 0.0, 1.0);
      vec2 gap = delta - t * edge;
      float gapSq = dot(gap, gap);
      nearestSq = min(nearestSq, gapSq);
      bool endBar = a.x == b.x && (a.x == 0.0 || a.x == dimensions.x);
      int side = i == 0 ? outlineCount - 1 : i - 1;
      if (!endBar && perimeterSides[side] < 0.5) sideSq = min(sideSq, gapSq);
      a = b;
    }
    return vec2((inside ? 1.0 : -1.0) * sqrt(nearestSq), sqrt(sideSq));
  }

  void main() {
    vec2 segment = endM - startM;
    float span = max(length(segment), 0.00001);
    vec2 direction = segment / span;
    vec2 offset = pointM - startM;
    float along = dot(offset, direction);
    float lateral = dot(offset, vec2(-direction.y, direction.x));
    float across = abs(lateral);
    float dist = squareEnds ? across : length(offset - direction * clamp(along, 0.0, span));
    float pixel = max(squareEnds ? fwidth(lateral) : fwidth(dist), 0.00001);
    float alongPixel = max(fwidth(along), 0.00001);
    // Rectangle sides 0 and 2 are the negative and positive lateral rails.
    bool atRim = squareEnds && outlineCount == 0 &&
      (lateral < 0.0 ? perimeterSides[0] : perimeterSides[2]) > 0.5;
    if (atRim) dist = 0.0;
    float outlineInset = 0.0;
    if (outlineCount > 0) {
      vec2 clearance = outlineClearance(vec2(along, lateral), vec2(span, radiusM));
      outlineInset = clearance.x / max(fwidth(clearance.x), 0.00001);
      dist = radiusM - clearance.y;
      pixel = max(fwidth(clearance.y), 0.00001);
    }

    // Match terrainBrushWeight, including a hard edge at zero feather.
    float inner = radiusM * (1.0 - feather);
    float blend = clamp((dist - inner) / max(radiusM - inner, 0.00001), 0.0, 1.0);
    float weight = 0.5 + 0.5 * cos(3.14159265 * blend);
    float edge = 1.0 - smoothstep(0.5, 1.5, abs(dist - radiusM) / pixel);
    float boundary = 1.0 - smoothstep(0.2, 1.1, abs(dist - inner) / pixel);
    boundary *= smoothstep(1.0, 3.0, min(inner, radiusM - inner) / pixel);
    if (atRim) boundary = 0.0;

    // A single chevron points from Start to End, even for level grades.
    float size = min(min(radiusM * 0.72, span * 0.14), 11.0 * alongPixel);
    float arrowDist = max(abs(along - 0.6 * span + across), across - size);
    float arrowPixel = max(fwidth(arrowDist), 0.00001);
    float arrow = (1.0 - smoothstep(0.6, 1.8, arrowDist / arrowPixel))
      * smoothstep(2.0, 5.0, size / pixel);

    if (outlineCount > 0) {
      if (outlineInset < 0.0) discard;
      edge = 1.0 - smoothstep(1.0, 2.0, outlineInset);
    } else if (squareEnds) {
      // Keep both end bars inside the run. Only the lateral edges feather.
      float endClearance = min(along, span - along);
      if (endClearance < 0.0 || across > radiusM) discard;
      float inset = min(endClearance / alongPixel, (radiusM - across) / pixel);
      edge = 1.0 - smoothstep(1.0, 2.0, inset);
    } else if (dist > radiusM + 1.5 * pixel) discard;
    vec3 tint = mix(vec3(0.04, 0.89, 0.88), vec3(1.0), boundary);
    tint = mix(tint, vec3(0.0, 0.94, 1.0), edge);
    tint = mix(tint, vec3(0.956, 0.604, 0.007), arrow);
    float fill = dist <= radiusM ? 0.07 + 0.25 * weight : 0.0;
    gl_FragColor = vec4(tint, max(max(fill, boundary * 0.72), max(edge, arrow)));
    #include <colorspace_fragment>
  }
`;

export function StraightGradeOverlay({ geometry, start, end, radiusM, feather, squareEnds, outline, perimeterSides, depthTest }: Props) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    uniforms: {
      startM: { value: new THREE.Vector2() },
      endM: { value: new THREE.Vector2() },
      radiusM: { value: 0 },
      feather: { value: 0 },
      squareEnds: { value: false },
      outlineCount: { value: 0 },
      outlinePoints: { value: new Float32Array(16 * 2) },
      perimeterSides: { value: new Float32Array(16) },
    },
    transparent: true,
    toneMapped: false,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  }), []);
  useLayoutEffect(() => {
    material.uniforms.startM.value.set(start.xM, start.zM);
    material.uniforms.endM.value.set(end.xM, end.zM);
    material.uniforms.radiusM.value = radiusM;
    material.uniforms.feather.value = feather;
    material.uniforms.squareEnds.value = squareEnds;
    material.uniforms.outlineCount.value = outline?.length ?? 0;
    const sides = material.uniforms.perimeterSides.value;
    sides.fill(0);
    perimeterSides?.forEach((rim, i) => { sides[i] = Number(rim); });
    outline?.forEach((point, index) => {
      material.uniforms.outlinePoints.value[index * 2] = point.along;
      material.uniforms.outlinePoints.value[index * 2 + 1] = point.across;
    });
    material.depthTest = depthTest;
  }, [material, start.xM, start.zM, end.xM, end.zM, radiusM, feather, squareEnds, outline, perimeterSides, depthTest]);
  useEffect(() => () => material.dispose(), [material]);

  if (![start.xM, start.zM, end.xM, end.zM, radiusM, feather].every(Number.isFinite)
    || Math.hypot(end.xM - start.xM, end.zM - start.zM) < 0.01
    || (outline && (outline.length < 3 || outline.length > 16))
    || radiusM < 0.01 || radiusM > 1000 || feather < 0 || feather > 1) return null;

  // TerrainSurface owns the geometry and all pointer events.
  return <mesh geometry={geometry} material={material} dispose={null} raycast={() => null} />;
}
