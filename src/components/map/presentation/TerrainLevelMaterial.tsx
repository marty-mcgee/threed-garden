'use client';

import { useMemo } from 'react';
import { BackSide, Color, DoubleSide } from 'three';
import type { Node } from 'three/webgpu';
import { attribute, output, select, vec3, vec4 } from 'three/tsl';
import type { ProjectThreeDViewState } from '@/libraries/services/threed/markers/project-view-state-core';
import type { TerrainDefinition } from '@/libraries/services/threed/terrains/terrain-core';
import { sceneDisplayColor, sceneExposure } from './ground-photo-color';

export type TerrainLighting = NonNullable<ProjectThreeDViewState['terrainLighting']>;
type Appearance = TerrainDefinition['appearance'];

function levelColor(hex: string) {
  const { r, g, b } = new Color(hex);
  return vec3(r, g, b);
}

// Both Scene backends use nodes. Keep the same local metre thresholds and
// display equations as the Admin Terrain shader, including the no-palette case.
export function terrainColorNode(appearance: Appearance) {
  const { elevationColors: palette, style } = appearance;
  const height = attribute('terrainHeight', 'float');
  const range = appearance.noiseRecipe?.heightM || 100;
  if (style?.display === 'height') {
    const hue = height.div(range).clamp(0, 1).oneMinus().mul(4.5);
    return vec3(0, 4, 2).add(hue).mod(6).sub(3).abs().sub(1).clamp(0, 1);
  }

  const base = levelColor(appearance.color);
  let rgb: Node<'vec3'> = base;
  const above = height.sub(palette?.seaLevelM ?? 0);
  if (palette) {
    for (const [index, band] of palette.bands.entries()) {
      if (band.enabled === false) continue;
      rgb = select(above.greaterThanEqual(index ? band.fromM : 0), levelColor(band.color), rgb);
    }
    const water = palette.waterEnabled === false ? base : levelColor(palette.waterColor);
    rgb = select(above.lessThanEqual(0), water, rgb);
  }
  if (style && style.saturation !== 1) {
    const luminance = rgb.dot(vec3(.2126, .7152, .0722));
    rgb = rgb.sub(luminance).mul(style.saturation).add(luminance).clamp(0, 1);
  }
  if (style?.depthColor && palette && palette.waterEnabled !== false) {
    const depth = above.div(Math.max(range, .001)).mul(1.3).add(1).max(0).pow(6).mul(1.4);
    rgb = select(above.lessThanEqual(0), rgb.mul(depth), rgb);
  }
  return rgb;
}

// Keep full material lighting, including shadow contrast, at the Admin
// preview's unit exposure. The Scene's higher exposure still applies to Models.
// For a palette comparison, compensate the final full-screen ACES pass just
// like the Ground Map photograph. This also covers per-instance block colors.
const litOutput = vec4(output.rgb.div(sceneExposure), output.a);
const paletteOutput = vec4(sceneDisplayColor(output.rgb.clamp(0, 1), sceneExposure), output.a);

export function TerrainSurfaceMaterial({ lighting, colorNode, color = '#ffffff', roughness = 0.92, hidden = false }: {
  lighting: TerrainLighting;
  colorNode?: Node<'vec3'>;
  color?: string;
  roughness?: number;
  hidden?: boolean;
}) {
  const props = {
    color,
    colorNode: colorNode ?? null,
    side: DoubleSide,
    colorWrite: !hidden,
    depthWrite: !hidden,
  };
  // Let the light-facing surface receive shadows without writing its own
  // depth into the filtered shadow map. Slopes facing away still cast.
  return lighting === 'palette'
    ? <meshBasicNodeMaterial {...props} outputNode={paletteOutput} fog={false} />
    : <meshStandardNodeMaterial {...props} shadowSide={BackSide} outputNode={litOutput} roughness={roughness} />;
}

export function TerrainLevelMaterial({ appearance, lighting }: {
  appearance: Appearance;
  lighting: TerrainLighting;
}) {
  const colorNode = useMemo(() => terrainColorNode(appearance), [appearance]);
  return <TerrainSurfaceMaterial lighting={lighting} colorNode={colorNode} hidden={appearance.style?.surface === 'blocks'} />;
}
