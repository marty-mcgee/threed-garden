import { defaultTerrainElevationColors, extendTerrainToMap, terrainElevationRange, type ProjectTerrainSurface, type TerrainDefinition } from '@/libraries/services/threed/terrains/terrain-core';

export const formatTerrainMeasurement = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 4,
  roundingMode: 'trunc',
  useGrouping: false,
}).format;

// Earlier map imports generated this exact six-color ramp. Only offer the
// corrected draft for a complete match, leaving hand-edited palettes alone.
const previousImportColors = [
  '#435d35',
  '#536c39',
  '#637d45',
  '#697f42',
  '#6f8145',
  '#738146',
];

export function previewImportedBandColors(saved: TerrainDefinition): TerrainDefinition {
  const { site, elevationColors } = saved.appearance;
  if (!site?.perimeter || !elevationColors
    || !previousImportColors.every((color, index) => elevationColors.bands[index]?.color.toLowerCase() === color)) return saved;
  const defaults = defaultTerrainElevationColors();
  return {
    ...saved,
    appearance: {
      ...saved.appearance,
      elevationColors: {
        ...elevationColors,
        bands: elevationColors.bands.map((band, index) => ({
          ...band,
          color: defaults.bands[index].color,
        })),
      },
    },
  };
}

// Keep both Admin previews in the original grid's local metres so sculpting
// and drawing handles stay on the same samples when a perimeter is added.
function resolvePreview(definition: TerrainDefinition): ProjectTerrainSurface {
  const source = {
    name: 'Preview',
    definition,
    placement: {
      id: null,
      threedId: 1,
      terrainId: 1,
      terrainRevision: 1,
      centerXM: 0,
      centerZM: 0,
      rotationYDeg: 0,
      scale: 1,
    },
  };
  const site = definition.appearance.site;
  if (!site?.perimeter) return source;
  const p = site.perimeter;
  const angle = site.rotationYDeg * Math.PI / 180;
  const x = p.centerXM - site.centerXM;
  const z = p.centerZM - site.centerZM;
  return extendTerrainToMap(source, {
    centerX: x * Math.cos(angle) - z * Math.sin(angle),
    centerZ: x * Math.sin(angle) + z * Math.cos(angle),
    rotationY: p.rotationYDeg - site.rotationYDeg,
    width: p.widthM,
    length: p.lengthM,
  }, 1 / site.scale);
}

// Resolve once per draft for the height map, brushes, Canvas and color feedback.
export function terrainPreviewSurface(definition: TerrainDefinition) {
  const preview = resolvePreview(definition);
  return {
    ...preview,
    ...terrainElevationRange(preview.definition),
  };
}

export type TerrainPreview = ReturnType<typeof terrainPreviewSurface>;
