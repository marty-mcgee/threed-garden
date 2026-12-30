'use client';

import { useLayoutEffect, useMemo } from 'react';
import { BackSide, Color, DoubleSide, Texture } from 'three';
import type { Node } from 'three/webgpu';
import { attribute, cameraPosition, equirectUV, mix, mx_noise_float, output, positionWorld, select, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import type { ProjectThreeDViewState } from '@/libraries/services/threed/markers/project-view-state-core';
import type { TerrainDefinition, ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';
import type { DesignDocument } from '@/libraries/services/threed/design/document';
import { paintTerrainContact } from './terrain-contact';
import { sceneDisplayColor, sceneExposure } from './ground-photo-color';

export type TerrainLighting = NonNullable<ProjectThreeDViewState['terrainLighting']>;
type Appearance = TerrainDefinition['appearance'];

function levelColor(hex: string) {
  const { r, g, b } = new Color(hex);
  return vec3(r, g, b);
}

// Both Scene backends use nodes. Keep the same local metre thresholds and
// display equations as the Admin Terrain shader, including the no-palette case.
export function terrainColorNode(appearance: Appearance, detail?: Node<'float'>) {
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
      const color = levelColor(band.color);
      if (detail && index) {
        // Feather only the lit transition. Keep the shoreline and palette lookup exact.
        const edge = above.sub(band.fromM).add(detail.mul(.015));
        rgb = mix(rgb, color, smoothstep(-.035, .035, edge));
      } else {
        rgb = select(above.greaterThanEqual(index ? band.fromM : 0), color, rgb);
      }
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

interface LevelProps {
  appearance: Appearance;
  lighting: TerrainLighting;
  surface?: ProjectTerrainSurface;
  metersPerSceneUnit?: number;
  sky?: Texture | null;
  architecture?: DesignDocument;
  visibleLevelId?: string | string[];
  shadowStrength?: number;
}

export function terrainDetailNodes(surface: ProjectTerrainSurface, unit: number, mask: Texture, strength: Node<'float'>, sky?: Texture | null) {
  const { placement, definition } = surface;
  const { appearance } = definition;
  const angle = placement.rotationYDeg * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const delta = positionWorld.xz.mul(unit).sub(vec2(placement.centerXM, placement.centerZM));
  const local = vec2(delta.x.mul(cos).sub(delta.y.mul(sin)), delta.x.mul(sin).add(delta.y.mul(cos)));
  const extent = vec2(definition.widthM, definition.lengthM).mul(placement.scale);
  const uv = local.div(extent).add(.5);
  const metres = local.div(placement.scale);
  const patches = mx_noise_float(metres.mul(.8));
  const tufts = mx_noise_float(metres.mul(4.5));
  const distanceM = cameraPosition.sub(positionWorld).length().mul(unit);
  const fine = mx_noise_float(metres.mul(vec2(33, 19))).mul(smoothstep(5, 28, distanceM).oneMinus());
  const rgb = terrainColorNode(appearance, tufts);
  const vegetation = rgb.g.sub(rgb.r).mul(16).clamp(0, 1);
  const grain = patches.mul(.28).add(tufts.mul(.36)).add(fine.mul(.5));
  const variation = grain.mul(vegetation.mul(.65).add(.35)).add(1).clamp(.52, 1.36);
  const contact = texture(mask, uv).r.oneMinus().mul(strength).mul(.65).oneMinus();
  const base = rgb.mul(variation).mul(contact);
  // Short, leaning grass strokes fade before they become subpixel noise.
  const blades = sky ? mx_noise_float(vec2(metres.x.add(metres.y.mul(.32)).mul(52), metres.y.mul(13)))
    .mul(vegetation).mul(smoothstep(3, 15, distanceM).oneMinus()) : null;
  const land = blades ? base.mul(blades.mul(vec3(.46, .35, .14)).add(1)) : base;
  const water = appearance.elevationColors;
  const colorNode = water && water.waterEnabled !== false
    ? select(attribute('terrainHeight', 'float').lessThanEqual(water.seaLevelM), rgb, land)
    : land;
  // Ease distant terrain into the ThreeD Default canvas without adding a
  // ground plane beyond the saved footprint or fogging the architecture.
  const margin = uv.sub(.5).abs();
  // Keep the sky transition within the outer 2% or 1.5 metres, whichever
  // is narrower. Large sites otherwise lose several metres of surface detail.
  const edgeDistance = extent.mul(.5).sub(local.abs());
  const edgeWidth = Math.min(1.5, Math.min(definition.widthM, definition.lengthM) * placement.scale * .02);
  const fade = sky
    ? smoothstep(0, edgeWidth, edgeDistance.x.min(edgeDistance.y)).oneMinus()
    : smoothstep(.39, .5, margin.x.max(margin.y));
  const rim = fade.mul(smoothstep(12, 32, distanceM));
  const backdrop = sky
    ? texture(sky, equirectUV(positionWorld.sub(cameraPosition).normalize())).rgb
    : levelColor('#41464c');
  const outputNode = vec4(mix(litOutput.rgb, backdrop, sky ? rim : rim.mul(.9)), output.a);
  return {
    colorNode,
    outputNode,
  };
}

function DetailedTerrain({ surface, metersPerSceneUnit = 1, sky, architecture, visibleLevelId, shadowStrength = 0 }: LevelProps & { surface: ProjectTerrainSurface }) {
  const mask = useMemo(() => new Texture<HTMLCanvasElement>(), []);
  const strength = useMemo(() => uniform(0), []);
  const shadowDesign = shadowStrength > 0 ? architecture : undefined;
  useLayoutEffect(() => {
    strength.value = shadowStrength;
  }, [strength, shadowStrength]);
  useLayoutEffect(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    mask.image = canvas;
    mask.flipY = false;
    return () => mask.dispose();
  }, [mask]);
  useLayoutEffect(() => {
    paintTerrainContact(mask.image, surface, shadowDesign, visibleLevelId);
    mask.needsUpdate = true;
  }, [mask, surface, shadowDesign, visibleLevelId]);
  const nodes = useMemo(() => terrainDetailNodes(surface, metersPerSceneUnit, mask, strength, sky),
    [surface, metersPerSceneUnit, mask, strength, sky]);
  return <meshStandardNodeMaterial key={sky?.uuid ?? 'solid'} {...nodes} side={DoubleSide} shadowSide={BackSide} roughness={.92} />;
}

export function TerrainLevelMaterial(props: LevelProps) {
  const { appearance, lighting, surface } = props;
  const colorNode = useMemo(() => terrainColorNode(appearance), [appearance]);
  if (surface && lighting === 'scene' && appearance.style?.display !== 'height' && appearance.style?.surface !== 'blocks') {
    return <DetailedTerrain {...props} surface={surface} />;
  }
  return <TerrainSurfaceMaterial lighting={lighting} colorNode={colorNode} hidden={appearance.style?.surface === 'blocks'} />;
}
