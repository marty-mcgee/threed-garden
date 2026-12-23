'use client';

import { useMemo } from 'react';
import { Color, DoubleSide } from 'three';
import type { Node } from 'three/webgpu';
import { attribute, select, vec3 } from 'three/tsl';
import { TerrainMaterial } from '@/components/threed/terrains/TerrainMaterial';
import type { TerrainDefinition } from '@/libraries/services/threed/terrains/terrain-core';

function levelColor(hex: string) {
  const { r, g, b } = new Color(hex);
  return vec3(r, g, b);
}

// SceneCanvas uses the node renderer for both WebGPU and WebGL 2.
// Compare the interpolated local height per pixel, before lighting.
export function TerrainLevelMaterial({ appearance, preview }: {
  appearance: TerrainDefinition['appearance'];
  preview: boolean;
}) {
  const colorNode = useMemo(() => {
    const palette = appearance.elevationColors;
    if (!palette || (!preview && appearance.style?.display === 'height')) return null;
    const above = attribute('terrainHeight', 'float').sub(palette.seaLevelM);
    const base = levelColor(appearance.color);
    let land: Node<'vec3'> = base;
    palette.bands.forEach((band, index) => {
      if (band.enabled === false) return;
      land = select(above.greaterThanEqual(index ? band.fromM : 0), levelColor(band.color), land);
    });
    const water = palette.waterEnabled === false ? base : levelColor(palette.waterColor);
    const rgb = select(above.lessThanEqual(0), water, land);
    const style = appearance.style;
    if (!style) return rgb;
    const luminance = rgb.dot(vec3(.2126, .7152, .0722));
    const adjusted = rgb.sub(luminance).mul(style.saturation).add(luminance).clamp(0, 1);
    if (!style.depthColor || palette.waterEnabled === false) return adjusted;
    const range = appearance.noiseRecipe?.heightM || 100;
    const depth = above.div(range * 1.3).add(1).max(0).pow(6).mul(1.4);
    return select(above.lessThanEqual(0), adjusted.mul(depth), adjusted);
  }, [appearance, preview]);

  if (!colorNode) return <TerrainMaterial appearance={appearance} roughness={0.92} />;
  const blocks = appearance.style?.surface === 'blocks';
  return <meshStandardNodeMaterial colorNode={colorNode} roughness={0.92} side={DoubleSide} colorWrite={!blocks} depthWrite={!blocks} />;
}
