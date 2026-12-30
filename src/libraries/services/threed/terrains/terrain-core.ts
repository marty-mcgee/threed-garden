import type { ProjectGroundMapTransform } from '../ground-maps/project-ground-map-core';

export const terrainBandNames = [
  'Shore',
  'Beach',
  'Shrub',
  'Forest',
  'Stone',
  'Snow',
] as const;

export const maxTerrainGridSize = 257;
// threed_terrain_columns_check and threed_terrain_rows_check apply only to stored revisions.
const maxSavedTerrainGridSize = 129;

export function terrainSaveGridError(columns: number, rows: number) {
  if (columns <= maxSavedTerrainGridSize && rows <= maxSavedTerrainGridSize) return '';
  return `This ${columns} × ${rows} grid is preview only. To save, use Generate Terrain with at most ${maxSavedTerrainGridSize} columns and ${maxSavedTerrainGridSize} rows.`;
}

export const maxTerrainRequestBytes = 2_000_000;

export interface TerrainStyle {
  surface: 'mesh' | 'blocks';
  resolution: number;
  display: 'color' | 'height';
  flatWater: boolean;
  saturation: number;
  depthColor: boolean;
  lighting: 'standard' | 'warm';
  background: string;
}

export const defaultTerrainStyle = (): TerrainStyle => ({
  surface: 'mesh',
  resolution: 150,
  display: 'color',
  flatWater: false,
  saturation: 1,
  depthColor: false,
  lighting: 'standard',
  background: '#08182a',
});

export interface TerrainNoiseRecipe {
  version: 1;
  seed: number;
  heightM: number;
  scale: number;
  detail: number;
  fuzziness: number;
}

export function parseTerrainNoiseRecipe(value: unknown): TerrainNoiseRecipe {
  const input = object(value);
  if (input.version !== 1 || Object.keys(input).some(key => !['version', 'seed', 'heightM', 'scale', 'detail', 'fuzziness'].includes(key))) throw new TerrainInputError('Invalid natural generation recipe.');
  return {
    version: 1,
    seed: bounded(input.seed, 0, 1, 'noise Seed'),
    heightM: bounded(input.heightM, 0, 500, 'noise Height'),
    scale: bounded(input.scale, 0.01, 1, 'noise Scale'),
    detail: bounded(input.detail, 0.01, 1, 'noise Detail'),
    fuzziness: bounded(input.fuzziness, 0.01, 1, 'noise Fuzziness'),
  };
}

export function parseTerrainStyle(value: unknown): TerrainStyle {
  const input = object(value);
  if (Object.keys(input).some(key => !Object.keys(defaultTerrainStyle()).includes(key))
    || !['mesh', 'blocks'].includes(String(input.surface)) || !['color', 'height'].includes(String(input.display))
    || !['standard', 'warm'].includes(String(input.lighting)) || typeof input.flatWater !== 'boolean'
    || typeof input.depthColor !== 'boolean' || typeof input.background !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(input.background)) throw new TerrainInputError('Invalid Terrain display settings.');
  const resolution = bounded(input.resolution, 20, 500, 'display resolution');
  if (!Number.isInteger(resolution)) throw new TerrainInputError('Resolution must be a whole number.');
  return {
    surface: input.surface as TerrainStyle['surface'],
    resolution,
    display: input.display as TerrainStyle['display'],
    flatWater: input.flatWater,
    saturation: bounded(input.saturation, 0, 2, 'saturation'),
    depthColor: input.depthColor,
    lighting: input.lighting as TerrainStyle['lighting'],
    background: input.background,
  };
}

export interface TerrainElevationColors {
  /** Retained for saved-revision compatibility; elevation palettes render as sharp height bands. */
  rendering?: 'smooth' | 'bands';
  seaLevelM: number;
  waterColor: string;
  waterEnabled?: boolean;
  bands: { fromM: number; color: string; enabled?: boolean }[];
}

export function defaultTerrainElevationColors(): TerrainElevationColors {
  return {
    seaLevelM: 0,
    waterColor: '#00a9ff',
    rendering: 'bands',
    bands: [
      {
        fromM: 0,
        color: '#ffd68f',
      },
      {
        fromM: 0.08,
        color: '#e6c58d',
      },
      {
        fromM: 0.2,
        color: '#9ea667',
      },
      {
        fromM: 0.6,
        color: '#586647',
      },
      {
        fromM: 1.2,
        color: '#656565',
      },
      {
        fromM: 1.6,
        color: '#ffffff',
      },
    ],
  };
}

export function parseTerrainElevationColors(value: unknown): TerrainElevationColors {
  const fail = (): never => { throw new Error('Terrain colors require six increasing thresholds from Shore to Snow between 0 and 2000 m above Sea Level. Shore width and Beach start share a positive boundary below Shrub from. Use valid hex colors and a Sea Level between -1000 and 1000 m.'); };
  if (!value || typeof value !== 'object' || Array.isArray(value)) return fail();
  const input = value as Record<string, unknown>;
  const color = (value: unknown): string => typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value : fail();
  if (Object.keys(input).some(key => key !== 'seaLevelM' && key !== 'waterColor' && key !== 'waterEnabled' && key !== 'bands' && key !== 'rendering')
    || (input.rendering !== undefined && input.rendering !== 'smooth' && input.rendering !== 'bands')
    || (input.waterEnabled !== undefined && typeof input.waterEnabled !== 'boolean')
    || typeof input.seaLevelM !== 'number' || !Number.isFinite(input.seaLevelM) || Math.abs(input.seaLevelM) > 1000
    || !Array.isArray(input.bands) || input.bands.length !== terrainBandNames.length) return fail();
  let previous = -1;
  const bands = input.bands.map((raw: unknown) => {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail();
    const band = raw as Record<string, unknown>;
    if (Object.keys(band).some(key => key !== 'fromM' && key !== 'color' && key !== 'enabled')
      || (band.enabled !== undefined && typeof band.enabled !== 'boolean')
      || typeof band.fromM !== 'number' || !Number.isFinite(band.fromM)
      || band.fromM < 0 || band.fromM <= previous || band.fromM > 2000) return fail();
    previous = band.fromM;
    return {
      fromM: band.fromM,
      color: color(band.color),
      ...(band.enabled === undefined ? {} : { enabled: band.enabled }),
    };
  });
  return {
    seaLevelM: input.seaLevelM,
    waterColor: color(input.waterColor),
    ...(input.rendering === undefined ? {} : { rendering: input.rendering as 'smooth' | 'bands' }),
    ...(input.waterEnabled === undefined ? {} : { waterEnabled: input.waterEnabled }),
    bands,
  };
}

// Starting Level Colors for an Admin alignment draft without an authored palette.
export function terrainLevelPreview(definition: TerrainDefinition): TerrainElevationColors {
  if (definition.appearance.elevationColors) return definition.appearance.elevationColors;
  let low = Infinity;
  let high = -Infinity;
  for (const height of definition.heightsM) {
    low = Math.min(low, height);
    high = Math.max(high, height);
  }
  const step = Math.max((high - low) / terrainBandNames.length, .001);
  const defaults = defaultTerrainElevationColors();
  const seaLevelM = Math.max(-1000, low - .0001);
  return {
    seaLevelM,
    waterEnabled: false,
    waterColor: defaults.waterColor,
    bands: defaults.bands.map(({ color }, index) => ({
      color,
      fromM: index === 0 ? 0 : low - seaLevelM + index * step,
    })),
  };
}

export function terrainLevelIndex(settings: TerrainElevationColors, heightM: number) {
  const above = heightM - settings.seaLevelM;
  if (above <= 0) return settings.waterEnabled === false ? -1 : -2;
  for (let index = settings.bands.length - 1; index >= 0; index--) {
    const band = settings.bands[index];
    if (band.enabled !== false && (index === 0 || above >= band.fromM)) return index;
  }
  return -1;
}

export function terrainElevationColor(settings: TerrainElevationColors, heightM: number, fallbackColor = '#58823f'): string {
  const index = terrainLevelIndex(settings, heightM);
  return index === -2 ? settings.waterColor : settings.bands[index]?.color ?? fallbackColor;
}

export class TerrainInputError extends Error {}

export interface TerrainBrushSettings {
  radiusM: number;
  strengthM: number;
  feather: number;
  startHeightM: number;
  endHeightM: number;
  fillArea: boolean;
}

export function defaultTerrainBrushSettings(): TerrainBrushSettings {
  return {
    radiusM: 4,
    strengthM: 0.5,
    feather: 0.5,
    startHeightM: 2,
    endHeightM: 2,
    fillArea: false,
  };
}

export function parseTerrainBrushSettings(value: unknown): TerrainBrushSettings {
  const input = object(value);
  const keys = Object.keys(defaultTerrainBrushSettings());
  if (Object.keys(input).some(key => !keys.includes(key)) || typeof input.fillArea !== 'boolean') throw new TerrainInputError('Invalid Terrain brush settings.');
  return {
    radiusM: bounded(input.radiusM, 0.01, 1000, 'brush radius'),
    strengthM: bounded(input.strengthM, 0.01, 100, 'brush strength'),
    feather: bounded(input.feather, 0, 1, 'brush feather'),
    startHeightM: bounded(input.startHeightM, -1000, 1000, 'brush start elevation'),
    endHeightM: bounded(input.endHeightM, -1000, 1000, 'brush end elevation'),
    fillArea: input.fillArea,
  };
}

export const terrainEditorPanelKeys = [
  'heightMap',
  'generation',
  'display',
  'colors',
  'sculpt',
  'drawings',
] as const;

export type TerrainEditorPanels = Record<typeof terrainEditorPanelKeys[number], boolean>;

export function defaultTerrainEditorPanels(): TerrainEditorPanels {
  return {
    heightMap: true,
    generation: true,
    display: true,
    colors: true,
    sculpt: true,
    drawings: true,
  };
}

export function parseTerrainEditorPanels(value: unknown): TerrainEditorPanels {
  const saved = object(value);
  const input: Record<string, unknown> = { ...saved, display: saved.display ?? true };
  if (saved.display === null) throw new TerrainInputError('Invalid Terrain editor section visibility.');
  if (Object.keys(input).length !== terrainEditorPanelKeys.length || terrainEditorPanelKeys.some(key => typeof input[key] !== 'boolean')) {
    throw new TerrainInputError('Invalid Terrain editor section visibility.');
  }
  return Object.fromEntries(terrainEditorPanelKeys.map(key => [key, input[key]])) as TerrainEditorPanels;
}

export interface TerrainPreviewCamera {
  position: [number, number, number];
  target: [number, number, number];
  zoom: number;
  fov: number;
}

export function parseTerrainPreviewCamera(value: unknown): TerrainPreviewCamera {
  const input = object(value);
  if (Object.keys(input).some(key => !['position', 'target', 'zoom', 'fov'].includes(key))) throw new TerrainInputError('Invalid Terrain camera fields.');
  const vector = (value: unknown): [number, number, number] => {
    if (!Array.isArray(value) || value.length !== 3) throw new TerrainInputError('Invalid Terrain camera vector.');
    return value.map(item => bounded(item, -1000000, 1000000, 'camera coordinate')) as [number, number, number];
  };
  const position = vector(input.position);
  const target = vector(input.target);
  if (Math.hypot(...position.map((item, index) => item - target[index])) < 0.001) throw new TerrainInputError('Terrain camera must be separate from its target.');
  return {
    position,
    target,
    zoom: bounded(input.zoom, 0.01, 1000, 'camera zoom'),
    fov: bounded(input.fov, 1, 179, 'camera field of view'),
  };
}

export interface TerrainSite {
  centerXM: number;
  centerZM: number;
  rotationYDeg: number;
  scale: number;
  perimeter?: {
    centerXM: number;
    centerZM: number;
    widthM: number;
    lengthM: number;
    rotationYDeg: number;
  };
}

/** Only an explicit legacy Project fit can supply a missing Admin site. Never write it into a revision. */
export function legacyTerrainSite(
  placement: Pick<TerrainPlacementDraft, 'terrainId' | 'centerXM' | 'centerZM' | 'rotationYDeg' | 'scale'> | undefined,
  appearance: unknown,
  map: ProjectGroundMapTransform | undefined,
  unit: number,
): TerrainSite | undefined {
  if (!placement || !map?.groundMapId || !(map.fitTerrain ?? (map.extendTerrainId === placement.terrainId))
    || !appearance || typeof appearance !== 'object' || 'site' in appearance
    || !Number.isFinite(unit) || unit <= 0
    || !(Math.abs(map.centerX * unit) <= 100000 && Math.abs(map.centerZ * unit) <= 100000
      && map.width * unit >= .01 && map.width * unit <= 10000
      && map.length * unit >= .01 && map.length * unit <= 10000)) return undefined;
  return {
    centerXM: placement.centerXM,
    centerZM: placement.centerZM,
    rotationYDeg: placement.rotationYDeg,
    scale: placement.scale,
    perimeter: {
      centerXM: map.centerX * unit,
      centerZM: map.centerZ * unit,
      rotationYDeg: map.rotationY,
      widthM: map.width * unit,
      lengthM: map.length * unit,
    },
  };
}

export function parseTerrainSite(value: unknown): TerrainSite {
  const input = object(value);
  const fields = ['centerXM', 'centerZM', 'rotationYDeg'];
  if (Object.keys(input).some(key => !fields.includes(key) && key !== 'scale' && key !== 'perimeter')) {
    throw new TerrainInputError('Invalid Terrain site.');
  }
  const transform = (data: Record<string, unknown>) => ({
    centerXM: bounded(data.centerXM, -100000, 100000, 'X position'),
    centerZM: bounded(data.centerZM, -100000, 100000, 'Z position'),
    rotationYDeg: bounded(data.rotationYDeg, -360, 360, 'rotation'),
  });
  const site: TerrainSite = {
    ...transform(input),
    scale: bounded(input.scale, .01, 100, 'scale'),
  };
  if (input.perimeter !== undefined) {
    const perimeter = object(input.perimeter);
    if (Object.keys(perimeter).some(key => !fields.includes(key) && key !== 'widthM' && key !== 'lengthM')) {
      throw new TerrainInputError('Invalid Terrain perimeter.');
    }
    site.perimeter = {
      ...transform(perimeter),
      widthM: bounded(perimeter.widthM, .01, 10000, 'perimeter width'),
      lengthM: bounded(perimeter.lengthM, .01, 10000, 'perimeter length'),
    };
  }
  return site;
}

export interface TerrainDefinition {
  /** Derived Project surface only. Source samples keep their authored spacing. */
  mapEdges?: {
    width: number;
    length: number;
    offsetX: number;
    offsetZ: number;
    cos: number;
    sin: number;
    original: TerrainPlacementDraft;
  };
  formatVersion: 1;
  widthM: number;
  lengthM: number;
  columns: number;
  rows: number;
  heightsM: number[];
  appearance: {
    color: string;
    site?: TerrainSite;
    previewCamera?: TerrainPreviewCamera;
    style?: TerrainStyle;
    noiseRecipe?: TerrainNoiseRecipe;
    editorPanels?: TerrainEditorPanels;
    brushSettings?: TerrainBrushSettings;
    elevationColors?: TerrainElevationColors;
    authoring?: TerrainAuthoring;
    generation?: TerrainGenerationOptions & { version: 1; seed: number };
  };
}

export interface TerrainDrawing {
  id: string;
  mode: 'straight' | 'freeform';
  /** Absent on legacy paths, which retain their rounded end caps. */
  squareEnds?: boolean;
  /** Older drawings leave the zero-height perimeter unchanged. */
  followPerimeter?: boolean;
  /** Fraction along the run and signed fraction of the radius towards (-uz, ux). */
  outline?: { along: number; across: number }[];
  points: { xM: number; zM: number }[];
  radiusM: number;
  startHeightM: number;
  endHeightM: number;
  feather: number;
  hidden: boolean;
  fillArea?: boolean;
}

export interface TerrainBrushStroke {
  xM: number;
  zM: number;
  radiusM: number;
  changeM: number;
}

export interface TerrainAuthoring {
  baseHeightsM: number[];
  operations: ({ type: 'path'; drawing: TerrainDrawing } | { type: 'brush'; stroke: TerrainBrushStroke })[];
}

export const maxTerrainOperations = 256;

export interface TerrainPlacementDraft {
  id: string | null;
  threedId: number;
  terrainId: number;
  terrainRevision: number;
  centerXM: number;
  centerZM: number;
  rotationYDeg: number;
  scale: number;
}

export interface ProjectTerrainSurface {
  name: string;
  placement: TerrainPlacementDraft;
  definition: TerrainDefinition;
}

export function confirmsTerrainPlacement(requested: TerrainPlacementDraft | null, saved: unknown): boolean {
  let actual: TerrainPlacementDraft | null;
  try { actual = parseTerrainPlacement(saved); }
  catch { return false; }
  if (requested === null) return actual === null;
  if (!actual || !actual.id || (requested.id !== null && actual.id !== requested.id)) return false;
  return actual.threedId === requested.threedId
    && actual.terrainId === requested.terrainId
    && actual.terrainRevision === requested.terrainRevision
    && actual.centerXM === requested.centerXM
    && actual.centerZM === requested.centerZM
    && actual.rotationYDeg === requested.rotationYDeg
    && actual.scale === requested.scale;
}

export function parseProjectTerrainSurface(value: unknown): ProjectTerrainSurface | null {
  if (value === null || value === undefined) return null;
  const input = object(value);
  const placement = parseTerrainPlacement(input.placement);
  if (!placement || typeof input.name !== 'string') throw new TerrainInputError('Invalid Project Terrain.');
  return {
    name: input.name,
    placement,
    definition: parseTerrainDefinition(input.definition),
  };
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TerrainInputError('Invalid Terrain data.');
  return value as Record<string, unknown>;
}

function bounded(value: unknown, min: number, max: number, name: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max) {
    throw new TerrainInputError(`Invalid Terrain ${name}.`);
  }
  return value;
}

function positiveId(value: unknown, name: string): number {
  const number = bounded(value, 1, Number.MAX_SAFE_INTEGER, name);
  if (!Number.isSafeInteger(number)) throw new TerrainInputError(`Invalid Terrain ${name}.`);
  return number;
}

export function parseTerrainDefinition(value: unknown): TerrainDefinition {
  const input = object(value);
  if (input.formatVersion !== 1) throw new TerrainInputError('Unsupported Terrain format.');
  const columns = positiveId(input.columns, 'columns');
  const rows = positiveId(input.rows, 'rows');
  if (columns < 2 || columns > maxTerrainGridSize || rows < 2 || rows > maxTerrainGridSize) throw new TerrainInputError('Terrain grid must have 2–257 columns and rows.');
  const widthM = bounded(input.widthM, 0.01, 1000, 'width');
  const lengthM = bounded(input.lengthM, 0.01, 1000, 'length');
  if (!Array.isArray(input.heightsM) || input.heightsM.length !== columns * rows) {
    throw new TerrainInputError('Terrain height count does not match its grid.');
  }
  const heightsM = input.heightsM.map(height => bounded(height, -1000, 1000, 'height'));
  const appearance = object(input.appearance);
  if (Object.keys(appearance).some(key => key !== 'site' && key !== 'style' && key !== 'noiseRecipe' && key !== 'color' && key !== 'authoring' && key !== 'generation' && key !== 'elevationColors' && key !== 'previewCamera' && key !== 'editorPanels' && key !== 'brushSettings') || typeof appearance.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(appearance.color)) {
    throw new TerrainInputError('Invalid Terrain appearance.');
  }
  let elevationColors: TerrainElevationColors | undefined;
  if (appearance.elevationColors !== undefined) {
    try { elevationColors = parseTerrainElevationColors(appearance.elevationColors); }
    catch (error) { throw new TerrainInputError(error instanceof Error ? error.message : 'Invalid Terrain colors.'); }
  }
  const brushSettings = appearance.brushSettings === undefined ? undefined : parseTerrainBrushSettings(appearance.brushSettings);
  const editorPanels = appearance.editorPanels === undefined ? undefined : parseTerrainEditorPanels(appearance.editorPanels);
  const previewCamera = appearance.previewCamera === undefined ? undefined : parseTerrainPreviewCamera(appearance.previewCamera);
  const authoring = appearance.authoring === undefined ? undefined : parseTerrainAuthoring(appearance.authoring, columns * rows);
  validateTerrainBorder(heightsM, columns, rows, widthM, lengthM, authoring);
  const generation = appearance.generation === undefined ? undefined : parseTerrainGeneration(appearance.generation);
  return {
    formatVersion: 1,
    widthM,
    lengthM,
    columns,
    rows,
    heightsM,
    appearance: {
      color: appearance.color,
      ...(appearance.site === undefined ? {} : { site: parseTerrainSite(appearance.site) }),
      ...(appearance.style === undefined ? {} : { style: parseTerrainStyle(appearance.style) }),
      ...(appearance.noiseRecipe === undefined ? {} : { noiseRecipe: parseTerrainNoiseRecipe(appearance.noiseRecipe) }),
      ...(previewCamera ? { previewCamera } : {}),
      ...(editorPanels ? { editorPanels } : {}),
      ...(brushSettings ? { brushSettings } : {}),
      ...(elevationColors ? { elevationColors } : {}),
      ...(authoring ? { authoring } : {}),
      ...(generation ? { generation } : {}),
    },
  };
}

type TerrainOutline = NonNullable<TerrainDrawing['outline']>;

/** The last edge returns to the first vertex. Adjacent edges may split a straight side. */
export function terrainOutlineError(outline: TerrainOutline): string | undefined {
  if (!Array.isArray(outline) || outline.length < 3 || outline.length > 16) {
    return 'A Terrain outline needs 3 to 16 vertices.';
  }
  for (const point of outline) {
    if (!point || typeof point !== 'object' || Array.isArray(point)
      || Object.keys(point).some(key => key !== 'along' && key !== 'across')
      || !Number.isFinite(point.along) || point.along < 0 || point.along > 1
      || !Number.isFinite(point.across) || point.across < -1 || point.across > 1) {
      return 'Keep each outline vertex between Start and End and within the area width.';
    }
  }

  const epsilon = 1e-12;
  function side(a: TerrainOutline[number], b: TerrainOutline[number], c: TerrainOutline[number]) {
    const cross = (b.along - a.along) * (c.across - a.across) - (b.across - a.across) * (c.along - a.along);
    return Math.abs(cross) <= epsilon ? 0 : Math.sign(cross);
  }

  let twiceArea = 0;
  const count = outline.length;
  for (let i = 0; i < count; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % count];
    const c = outline[(i + 2) % count];
    const dx = b.along - a.along;
    const dz = b.across - a.across;
    if (Math.hypot(dx, dz) <= epsilon) return 'Separate adjacent outline vertices. Each edge needs a length.';
    if (!side(a, b, c) && dx * (c.along - b.along) + dz * (c.across - b.across) < 0) {
      return 'Adjacent outline edges cannot double back or overlap.';
    }
    twiceArea += a.along * b.across - b.along * a.across;
  }
  for (let i = 0; i < count; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % count];
    for (let j = i + 2; j < count; j++) {
      if (i === 0 && j === count - 1) continue;
      const c = outline[j];
      const d = outline[(j + 1) % count];
      if (Math.max(a.along, b.along) < Math.min(c.along, d.along) || Math.max(c.along, d.along) < Math.min(a.along, b.along)
        || Math.max(a.across, b.across) < Math.min(c.across, d.across) || Math.max(c.across, d.across) < Math.min(a.across, b.across)) continue;
      if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) {
        return 'Outline edges cannot cross, touch or overlap other edges.';
      }
    }
  }
  if (Math.abs(twiceArea) <= epsilon) return 'The outline must enclose an area.';
}

function checkedTerrainOutline(value: unknown, mode: unknown, squareEnds: unknown): TerrainOutline | undefined {
  if (value === undefined) return;
  if (mode !== 'straight' || squareEnds !== true) {
    throw new TerrainInputError('An outline requires a Straight drawing with square ends.');
  }
  if (!Array.isArray(value)) throw new TerrainInputError('A Terrain outline must be a list of vertices.');
  const error = terrainOutlineError(value);
  if (error) throw new TerrainInputError(error);
  return value;
}

function parseTerrainAuthoring(value: unknown, heightCount: number): TerrainAuthoring {
  const input = object(value);
  if (!Array.isArray(input.baseHeightsM) || input.baseHeightsM.length !== heightCount || !Array.isArray(input.operations) || input.operations.length > maxTerrainOperations) {
    throw new TerrainInputError('Invalid Terrain drawing history.');
  }
  const baseHeightsM = input.baseHeightsM.map(height => bounded(height, -1000, 1000, 'base height'));
  const operations = input.operations.map((raw): TerrainAuthoring['operations'][number] => {
    const operation = object(raw);
    if (operation.type === 'brush') {
      const stroke = object(operation.stroke);
      return { type: 'brush', stroke: {
        xM: bounded(stroke.xM, -1000, 1000, 'brush X'),
        zM: bounded(stroke.zM, -1000, 1000, 'brush Z'),
        radiusM: bounded(stroke.radiusM, 0.01, 1000, 'brush radius'),
        changeM: bounded(stroke.changeM, -1000, 1000, 'brush change'),
      } };
    }
    if (operation.type !== 'path') throw new TerrainInputError('Invalid Terrain drawing operation.');
    const drawing = object(operation.drawing);
    if (typeof drawing.id !== 'string' || !/^[0-9a-f-]{36}$/i.test(drawing.id)
      || (drawing.mode !== 'straight' && drawing.mode !== 'freeform') || typeof drawing.hidden !== 'boolean'
      || !Array.isArray(drawing.points) || drawing.points.length < 2 || drawing.points.length > 256) {
      throw new TerrainInputError('Invalid Terrain drawing.');
    }
    const points = drawing.points.map(rawPoint => {
      const point = object(rawPoint);
      return { xM: bounded(point.xM, -1000, 1000, 'drawing X'), zM: bounded(point.zM, -1000, 1000, 'drawing Z') };
    });
    if (drawing.squareEnds !== undefined) {
      if (typeof drawing.squareEnds !== 'boolean' || drawing.mode !== 'straight' || points.length !== 2
        || Math.hypot(points[1].xM - points[0].xM, points[1].zM - points[0].zM) < 0.01) {
        throw new TerrainInputError('An end shape requires a Straight drawing with two distinct endpoints.');
      }
    }
    const outline = checkedTerrainOutline(drawing.outline, drawing.mode, drawing.squareEnds);
    checkPerimeterMode(drawing.followPerimeter, drawing.mode, points.length);
    if (drawing.fillArea !== undefined && typeof drawing.fillArea !== 'boolean') throw new TerrainInputError('Invalid filled plateau option.');
    if (drawing.fillArea) {
      if (drawing.mode !== 'freeform' || drawing.startHeightM !== drawing.endHeightM) throw new TerrainInputError('Filled plateaus require a freeform boundary and one elevation.');
      validatePlateau(points);
    }
    return { type: 'path', drawing: {
      id: drawing.id,
      mode: drawing.mode,
      ...(drawing.squareEnds === undefined ? {} : { squareEnds: drawing.squareEnds }),
      ...(drawing.followPerimeter === undefined ? {} : { followPerimeter: drawing.followPerimeter }),
      ...(outline && {
        outline: outline.map(({ along, across }) => ({
          along,
          across,
        })),
      }),
      points,
      radiusM: bounded(drawing.radiusM, 0.01, 1000, 'drawing radius'),
      startHeightM: bounded(drawing.startHeightM, -1000, 1000, 'start elevation'),
      endHeightM: bounded(drawing.endHeightM, -1000, 1000, 'end elevation'),
      feather: bounded(drawing.feather, 0, 1, 'edge feather'),
      hidden: drawing.hidden,
      ...(drawing.fillArea !== undefined ? { fillArea: drawing.fillArea } : {}),
    } };
  });
  return { baseHeightsM, operations };
}

export function parseTerrainPlacement(value: unknown): TerrainPlacementDraft | null {
  if (value === null) return null;
  const input = object(value);
  const id = input.id === null ? null : typeof input.id === 'string' && /^[0-9a-fA-F-]{36}$/.test(input.id) ? input.id : null;
  if (input.id !== null && id === null) throw new TerrainInputError('Invalid Terrain placement identity.');
  return {
    id,
    threedId: positiveId(input.threedId, 'ThreeD Module'),
    terrainId: positiveId(input.terrainId, 'identity'),
    terrainRevision: positiveId(input.terrainRevision, 'revision'),
    centerXM: bounded(input.centerXM, -100000, 100000, 'X position'),
    centerZM: bounded(input.centerZM, -100000, 100000, 'Z position'),
    rotationYDeg: bounded(input.rotationYDeg, -360, 360, 'rotation'),
    scale: bounded(input.scale, 0.01, 100, 'scale'),
  };
}

export const maxTerrainReliefM = 500;

export interface TerrainGenerationOptions {
  reliefM: number;
  hillSize: number;
  detail: number;
  transitionRadiusM?: number;
}

function parseTerrainGeneration(value: unknown): TerrainGenerationOptions & { version: 1; seed: number } {
  const input = object(value);
  if (Object.keys(input).some(key => !['version', 'seed', 'reliefM', 'hillSize', 'detail', 'transitionRadiusM'].includes(key)) || input.version !== 1 || !Number.isSafeInteger(input.seed)) throw new TerrainInputError('Invalid Terrain generation settings.');
  return {
    version: 1,
    seed: input.seed as number,
    reliefM: bounded(input.reliefM, 0, maxTerrainReliefM, 'relief (0-500 m)'),
    hillSize: bounded(input.hillSize, 0.5, 4, 'hill size (0.5–4)'),
    detail: bounded(input.detail, 0, 1, 'detail (0–100%)'),
    ...(input.transitionRadiusM === undefined ? {} : { transitionRadiusM: bounded(input.transitionRadiusM, 0, 1000, 'transition radius') }),
  };
}

// Separable cosine-weighted smoothing in metres. The original generator is
// unchanged when the optional radius is absent or zero in an older recipe.
function smoothTerrainTransitions(heights: number[], columns: number, rows: number, widthM: number, lengthM: number, radiusM: number): number[] {
  if (radiusM <= Math.min(widthM / (columns - 1), lengthM / (rows - 1))) return heights;
  let result = heights;
  for (const horizontal of [true, false]) {
    const spacing = horizontal ? widthM / (columns - 1) : lengthM / (rows - 1);
    const limit = Math.min(horizontal ? columns - 1 : rows - 1, Math.ceil(radiusM / spacing));
    const weights = Array.from({ length: limit + 1 }, (_, offset) => offset * spacing >= radiusM ? 0 : (1 + Math.cos(Math.PI * offset * spacing / radiusM)) / 2);
    const source = result;
    result = source.map((height, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      if (column === 0 || row === 0 || column === columns - 1 || row === rows - 1) return 0;
      let total = 0;
      let weight = 0;
      for (let offset = -limit; offset <= limit; offset++) {
        const x = horizontal ? column + offset : column;
        const z = horizontal ? row : row + offset;
        if (x < 0 || z < 0 || x >= columns || z >= rows) continue;
        const contribution = weights[Math.abs(offset)];
        total += source[z * columns + x] * contribution;
        weight += contribution;
      }
      return weight ? total / weight : height;
    });
  }
  return result.map(height => Number(height.toFixed(4)));
}

function validatePlateau(points: { xM: number; zM: number }[]): void {
  const area = points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length];
    return sum + point.xM * next.zM - next.xM * point.zM;
  }, 0);
  if (points.length < 3 || Math.abs(area) < 0.0001) throw new TerrainInputError('Draw a freeform boundary enclosing an area for a filled plateau.');
}

export function generateTerrainDefinition(seed: number, widthM = 40, lengthM = 40, columns = 33, rows = 33, options: TerrainGenerationOptions = { reliefM: 2, hillSize: 1, detail: 0.35 }): TerrainDefinition {
  if (!Number.isSafeInteger(seed)) throw new TerrainInputError('Invalid Terrain seed.');
  bounded(widthM, 0.01, 1000, 'width');
  bounded(lengthM, 0.01, 1000, 'length');
  const { reliefM, hillSize, detail } = options;
  const transitionRadiusM = options.transitionRadiusM === undefined ? undefined : bounded(options.transitionRadiusM, 0, 1000, 'transition radius');
  if (!Number.isFinite(reliefM) || reliefM < 0 || reliefM > maxTerrainReliefM || !Number.isFinite(hillSize) || hillSize < 0.5 || hillSize > 4 || !Number.isFinite(detail) || detail < 0 || detail > 1) {
    throw new TerrainInputError('Relief must be 0-500 m, hill size 0.5–4, and detail 0–100%.');
  }
  if (!Number.isSafeInteger(columns) || !Number.isSafeInteger(rows) || columns < 2 || columns > maxTerrainGridSize || rows < 2 || rows > maxTerrainGridSize) {
    throw new TerrainInputError('Columns and rows must each be whole numbers from 2 to 257. The current Terrain is unchanged.');
  }
  const heightsM: number[] = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const u = column / (columns - 1);
      const v = row / (rows - 1);
      const edge = Math.sin(Math.PI * u) ** 2 * Math.sin(Math.PI * v) ** 2;
      const wave = Math.sin(u * 9.7 / hillSize + seed * 0.17) * Math.cos(v * 8.3 / hillSize - seed * 0.11)
        + detail * Math.sin((u * 18.1 - v * 13.7) / hillSize + seed * 0.07);
      heightsM.push(row === 0 || column === 0 || row === rows - 1 || column === columns - 1
        ? 0
        : Number((edge * wave * reliefM).toFixed(4)));
    }
  }
  const transitions = transitionRadiusM === undefined ? {} : { transitionRadiusM };
  const generatedHeights = transitionRadiusM ? smoothTerrainTransitions(heightsM, columns, rows, widthM, lengthM, transitionRadiusM) : heightsM;
  return parseTerrainDefinition({ formatVersion: 1, widthM, lengthM, columns, rows, heightsM: generatedHeights, appearance: { color: '#58823f', generation: { version: 1, seed, reliefM, hillSize, detail, ...transitions } } });
}

export const STARTER_TERRAINS = {
  garden: { name: 'Flat Garden', widthM: 24, reliefM: 0 },
  meadow: { name: 'Gentle Meadow', widthM: 32, reliefM: 0.8 },
} as const;

export function generateStarterTerrain(starter: keyof typeof STARTER_TERRAINS, seed: number): TerrainDefinition {
  const { widthM, reliefM } = STARTER_TERRAINS[starter];
  return generateTerrainDefinition(seed, widthM, widthM, 17, 17, { reliefM, hillSize: 1.2, detail: 0.15 });
}

export function sculptTerrainDefinition(
  definition: TerrainDefinition,
  xM: number,
  zM: number,
  radiusM: number,
  changeM: number,
): TerrainDefinition {
  return applyTerrainSamples(definition, terrainBrushEvaluator(xM, zM, radiusM, changeM));
}

interface TerrainOperationEvaluator {
  followPerimeter?: boolean;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  apply: (height: number, x: number, z: number, spanX: number, spanZ: number, rim?: boolean) => number;
}

function checkPerimeterMode(value: unknown, mode: unknown, count: number): asserts value is boolean | undefined {
  if (value !== undefined && (typeof value !== 'boolean' || mode !== 'straight' || count !== 2)) {
    throw new TerrainInputError('Perimeter grading requires a Straight drawing with two endpoints.');
  }
}

// A signed source border must be explained by its saved grades. Arbitrary
// heights on a generated or imported grid still fail the original border gate.
function validateTerrainBorder(heights: number[], columns: number, rows: number, widthM: number, lengthM: number, authoring?: TerrainAuthoring) {
  const grades = (authoring?.operations ?? [])
    .filter(op => op.type === 'path' && op.drawing.followPerimeter !== undefined)
    .map(op => terrainOperationEvaluator(op, {
      widthM,
      lengthM,
    }));
  const spanX = widthM / (columns - 1);
  const spanZ = lengthM / (rows - 1);
  function check(col: number, row: number) {
    const index = row * columns + col;
    if (authoring?.baseHeightsM[index]) throw new TerrainInputError('Terrain base border must have zero height.');
    if (!grades.length && heights[index] === 0) return;
    const x = (col / (columns - 1) - 0.5) * widthM;
    const z = (row / (rows - 1) - 0.5) * lengthM;
    const expected = grades.reduce((h, grade) => grade.apply(h, x, z, spanX, spanZ, true), 0);
    if (heights[index] !== expected) throw new TerrainInputError('Terrain border height must match the saved grades.');
  }
  for (let col = 0; col < columns; col++) {
    check(col, 0);
    check(col, rows - 1);
  }
  for (let row = 1; row < rows - 1; row++) {
    check(0, row);
    check(columns - 1, row);
  }
}

function applyTerrainSamples(definition: TerrainDefinition, evaluator: TerrainOperationEvaluator): TerrainDefinition {
  const spanX = definition.widthM / (definition.columns - 1);
  const spanZ = definition.lengthM / (definition.rows - 1);
  const heightsM = definition.heightsM.map((height, index) => {
    const column = index % definition.columns;
    const row = Math.floor(index / definition.columns);
    const rim = column === 0 || row === 0 || column === definition.columns - 1 || row === definition.rows - 1;
    if (rim && evaluator.followPerimeter === undefined) return height;
    const x = (column / (definition.columns - 1) - 0.5) * definition.widthM;
    const z = (row / (definition.rows - 1) - 0.5) * definition.lengthM;
    if (x < evaluator.minX || x > evaluator.maxX || z < evaluator.minZ || z > evaluator.maxZ) return height;
    return evaluator.apply(height, x, z, spanX, spanZ, rim);
  });
  return {
    ...definition,
    heightsM,
  };
}

function terrainBrushEvaluator(xM: number, zM: number, radiusM: number, changeM: number): TerrainOperationEvaluator {
  if (![xM, zM, radiusM, changeM].every(Number.isFinite) || radiusM <= 0 || radiusM > 1000 || Math.abs(changeM) > 1000) {
    throw new TerrainInputError('Invalid Terrain brush.');
  }
  function apply(height: number, x: number, z: number): number {
    const distance = Math.hypot(x - xM, z - zM);
    if (distance >= radiusM) return height;
    const falloff = (1 + Math.cos(Math.PI * distance / radiusM)) / 2;
    return Number(Math.max(-1000, Math.min(1000, height + changeM * falloff)).toFixed(4));
  }
  return {
    minX: xM - radiusM,
    maxX: xM + radiusM,
    minZ: zM - radiusM,
    maxZ: zM + radiusM,
    apply,
  };
}

function terrainBrushWeight(distance: number, radiusM: number, feather: number): number {
  if (distance >= radiusM) return 0;
  const innerRadius = radiusM * (1 - feather);
  if (distance <= innerRadius || feather === 0) return 1;
  const progress = (distance - innerRadius) / (radiusM - innerRadius);
  return (1 + Math.cos(Math.PI * progress)) / 2;
}

function validateTerrainShape(radiusM: number, feather: number, heights: number[]): void {
  if (!Number.isFinite(radiusM) || radiusM <= 0 || radiusM > 1000 || !Number.isFinite(feather) || feather < 0 || feather > 1
    || heights.some(height => !Number.isFinite(height) || height < -1000 || height > 1000)) {
    throw new TerrainInputError('Invalid Terrain shaping controls.');
  }
}

/** Shape a corridor around a drawn straight or freeform path. */
export function shapeTerrainPathDefinition(
  definition: TerrainDefinition,
  path: { xM: number; zM: number }[],
  radiusM: number,
  startHeightM: number,
  endHeightM: number,
  feather: number,
  fillArea = false,
): TerrainDefinition {
  return applyTerrainSamples(definition, terrainPathEvaluator(path, radiusM, startHeightM, endHeightM, feather, fillArea));
}

type TerrainFrame = Pick<TerrainDefinition, 'widthM' | 'lengthM' | 'mapEdges'>;

const rectangleCorners: TerrainOutline = [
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

// Fit width rounds down to 0.0001 m. A side at the site boundary has no
// neighbouring ground to blend into. Interior sides keep their normal guard.
const rimTolerance = 0.000051;

export function gradePerimeterSides(surface: TerrainFrame, points: TerrainDrawing['points'], radiusM: number, outline = rectangleCorners) {
  const [start, end] = points;
  const dx = end.xM - start.xM;
  const dz = end.zM - start.zM;
  const ratio = radiusM / Math.hypot(dx, dz);
  const edge = surface.mapEdges;
  const corners = outline.map(({ along, across }) => {
    const x = start.xM + dx * along - dz * ratio * across;
    const z = start.zM + dz * along + dx * ratio * across;
    return {
      x: edge ? edge.cos * x + edge.sin * z + edge.offsetX : x,
      z: edge ? -edge.sin * x + edge.cos * z + edge.offsetZ : z,
    };
  });
  const hx = surface.widthM / 2 - rimTolerance;
  const hz = surface.lengthM / 2 - rimTolerance;
  return corners.map((a, i) => {
    const b = corners[(i + 1) % corners.length];
    return (a.x >= hx && b.x >= hx) || (a.x <= -hx && b.x <= -hx)
      || (a.z >= hz && b.z >= hz) || (a.z <= -hz && b.z <= -hz);
  });
}

// Work in local metres so blending has the same physical width on sloped and
// axis-aligned sides, regardless of the ratio between run length and width.
function terrainOutlineMask(
  outline: TerrainOutline,
  start: TerrainDrawing['points'][number],
  ux: number,
  uz: number,
  length: number,
  radius: number,
  blend: number,
  perimeterSides?: boolean[],
) {
  const vertices = outline.map(({ along, across }) => ({
    x: start.xM + ux * along * length - uz * across * radius,
    z: start.zM + uz * along * length + ux * across * radius,
    along,
  }));
  const edges = vertices.map((a, index) => {
    const b = vertices[(index + 1) % vertices.length];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    return {
      a,
      b,
      dx,
      dz,
      minX: Math.min(a.x, b.x),
      maxX: Math.max(a.x, b.x),
      minZ: Math.min(a.z, b.z),
      maxZ: Math.max(a.z, b.z),
      // Very short splits can coincide after translation to a distant site.
      inverseLengthSquared: dx || dz ? 1 / (dx * dx + dz * dz) : 0,
      endBar: a.along === b.along && (a.along === 0 || a.along === 1),
      atPerimeter: perimeterSides?.[index],
    };
  });
  const epsilon = 1e-9;
  const padding = perimeterSides ? rimTolerance : epsilon;
  const blendSquared = blend * blend;
  return {
    minX: Math.min(...edges.map(edge => edge.minX)) - padding,
    maxX: Math.max(...edges.map(edge => edge.maxX)) + padding,
    minZ: Math.min(...edges.map(edge => edge.minZ)) - padding,
    maxZ: Math.max(...edges.map(edge => edge.maxZ)) + padding,
    weight(x: number, z: number, spanX: number, spanZ: number) {
      let inside = false;
      let onPerimeterSide = false;
      let nearestSquared = blendSquared;
      for (const edge of edges) {
        const { a, b, dx, dz } = edge;
        const px = x - a.x;
        const pz = z - a.z;
        const cross = px * dz - pz * dx;
        if ((a.z > z) !== (b.z > z) && (cross < 0) === (dz > 0)) inside = !inside;
        if (edge.atPerimeter) {
          if (x >= edge.minX - padding && x <= edge.maxX + padding
            && z >= edge.minZ - padding && z <= edge.maxZ + padding
            && cross * cross * edge.inverseLengthSquared <= padding * padding) onPerimeterSide = true;
          continue;
        }

        // A changed sample influences every incident triangle. Check its cell
        // box against each segment, including notches between the box corners.
        if (edge.maxX > x - spanX + epsilon && edge.minX < x + spanX - epsilon
          && edge.maxZ > z - spanZ + epsilon && edge.minZ < z + spanZ - epsilon
          && Math.abs(cross) < (spanX - epsilon) * Math.abs(dz) + (spanZ - epsilon) * Math.abs(dx)) return 0;
        if (!blend || edge.endBar) continue;
        const t = Math.max(0, Math.min(1, (px * dx + pz * dz) * edge.inverseLengthSquared));
        const ex = px - t * dx;
        const ez = pz - t * dz;
        nearestSquared = Math.min(nearestSquared, ex * ex + ez * ez);
      }
      if (!inside && !onPerimeterSide) return 0;
      if (nearestSquared >= blendSquared) return 1;
      return (1 - Math.cos(Math.PI * Math.sqrt(nearestSquared) / blend)) / 2;
    },
  };
}

function terrainPathEvaluator(
  path: TerrainDrawing['points'],
  radiusM: number,
  startHeightM: number,
  endHeightM: number,
  feather: number,
  fillArea = false,
  squareEnds = false,
  outline?: TerrainOutline,
  perimeter?: TerrainFrame,
  followPerimeter?: boolean,
): TerrainOperationEvaluator {
  validateTerrainShape(radiusM, feather, [startHeightM, endHeightM, ...path.flatMap(point => [point.xM, point.zM])]);
  if (path.length < 2 || path.length > 256) throw new TerrainInputError('Draw a path with 2 to 256 points.');
  if (squareEnds && (path.length !== 2 || fillArea)) throw new TerrainInputError('A rectangular grade needs two endpoints.');
  if (outline && radiusM < 0.01) throw new TerrainInputError('An outline needs a width of at least 0.02 m.');
  if (fillArea) {
    validatePlateau(path);
    if (startHeightM !== endHeightM) throw new TerrainInputError('A filled plateau requires one elevation.');
    path = [...path, path[0]];
  }
  const lengths = [0];
  let minX = path[0].xM;
  let maxX = minX;
  let minZ = path[0].zM;
  let maxZ = minZ;
  for (let index = 1; index < path.length; index++) {
    minX = Math.min(minX, path[index].xM);
    maxX = Math.max(maxX, path[index].xM);
    minZ = Math.min(minZ, path[index].zM);
    maxZ = Math.max(maxZ, path[index].zM);
    lengths.push(lengths[index - 1] + Math.hypot(path[index].xM - path[index - 1].xM, path[index].zM - path[index - 1].zM));
  }
  const totalLength = lengths.at(-1) ?? 0;
  if (totalLength < 0.01) throw new TerrainInputError('Draw a longer Terrain path.');
  if (squareEnds) {
    // Project onto the finite run before applying any lateral blend. Clamping
    // the projection first would paint a semicircle beyond each endpoint.
    const [start, end] = path;
    const ux = (end.xM - start.xM) / totalLength;
    const uz = (end.zM - start.zM) / totalLength;
    const halfX = Math.abs(uz) * radiusM;
    const halfZ = Math.abs(ux) * radiusM;
    const epsilon = 1e-9;
    const boundary = outline ?? (perimeter ? rectangleCorners : undefined);
    const sides = perimeter && gradePerimeterSides(perimeter, path, radiusM, boundary);
    const mask = boundary && terrainOutlineMask(boundary, start, ux, uz, totalLength, radiusM, feather * radiusM, sides);
    return {
      followPerimeter,
      minX: mask?.minX ?? minX - halfX - epsilon,
      maxX: mask?.maxX ?? maxX + halfX + epsilon,
      minZ: mask?.minZ ?? minZ - halfZ - epsilon,
      maxZ: mask?.maxZ ?? maxZ + halfZ + epsilon,
      apply(height, x, z, spanX, spanZ, rim) {
        const dx = x - start.xM;
        const dz = z - start.zM;
        const along = dx * ux + dz * uz;
        // Keep interpolation on the inside of the end bars and lateral edges.
        const endMargin = spanX * Math.abs(ux) + spanZ * Math.abs(uz);
        if (!sides && (along < endMargin - epsilon || along > totalLength - endMargin + epsilon)) return height;
        const across = Math.abs(dz * ux - dx * uz);
        if (!sides && across + spanX * Math.abs(uz) + spanZ * Math.abs(ux) > radiusM + epsilon) return height;
        const weight = mask ? mask.weight(x, z, spanX, spanZ) : terrainBrushWeight(across, radiusM, feather);
        if (weight === 0) return height;
        if (rim && followPerimeter === false) return 0;
        const fraction = Math.max(0, Math.min(1, along / totalLength));
        const target = startHeightM + (endHeightM - startHeightM) * fraction;
        return Number((height + (target - height) * weight).toFixed(4));
      },
    };
  }
  function apply(height: number, x: number, z: number, _spanX: number, _spanZ: number, rim?: boolean): number {
    let nearestDistance = Infinity;
    let nearestProgress = 0;
    for (let segment = 1; segment < path.length; segment++) {
      const from = path[segment - 1];
      const to = path[segment];
      const dx = to.xM - from.xM;
      const dz = to.zM - from.zM;
      const segmentLengthSquared = dx * dx + dz * dz;
      if (segmentLengthSquared === 0) continue;
      const fraction = Math.max(0, Math.min(1, ((x - from.xM) * dx + (z - from.zM) * dz) / segmentLengthSquared));
      const distance = Math.hypot(x - from.xM - fraction * dx, z - from.zM - fraction * dz);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestProgress = (lengths[segment - 1] + fraction * Math.sqrt(segmentLengthSquared)) / totalLength;
      }
    }
    let inside = false;
    if (fillArea) {
      for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
        const a = path[i];
        const b = path[j];
        if ((a.zM > z) !== (b.zM > z) && x < (b.xM - a.xM) * (z - a.zM) / (b.zM - a.zM) + a.xM) inside = !inside;
      }
    }
    const weight = inside ? 1 : terrainBrushWeight(nearestDistance, radiusM, feather);
    if (rim && followPerimeter === false && weight > 0) return 0;
    const target = startHeightM + (endHeightM - startHeightM) * nearestProgress;
    return weight === 0 ? height : Number((height + (target - height) * weight).toFixed(4));
  }
  return {
    followPerimeter,
    minX: minX - radiusM,
    maxX: maxX + radiusM,
    minZ: minZ - radiusM,
    maxZ: maxZ + radiusM,
    apply,
  };
}

/** Evaluate a saved operation in source-local metres. Hidden drawings still shape the surface. */
function terrainOperationEvaluator(operation: TerrainAuthoring['operations'][number], surface: TerrainFrame): TerrainOperationEvaluator {
  if (operation.type === 'brush') {
    const { xM, zM, radiusM, changeM } = operation.stroke;
    return terrainBrushEvaluator(xM, zM, radiusM, changeM);
  }
  const { points, radiusM, startHeightM, endHeightM, feather, fillArea, squareEnds, followPerimeter } = operation.drawing;
  checkPerimeterMode(followPerimeter, operation.drawing.mode, points.length);
  const outline = checkedTerrainOutline(operation.drawing.outline, operation.drawing.mode, squareEnds);
  return terrainPathEvaluator(points, radiusM, startHeightM, endHeightM, feather, fillArea, squareEnds, outline,
    followPerimeter === undefined ? undefined : surface, followPerimeter);
}

export function updateTerrainAuthoring(definition: TerrainDefinition, operations: TerrainAuthoring['operations']): TerrainDefinition {
  if (operations.length > maxTerrainOperations) throw new TerrainInputError(`Terrain supports up to ${maxTerrainOperations} drawing and brush operations.`);
  const baseHeightsM = definition.appearance.authoring?.baseHeightsM ?? definition.heightsM;
  let next: TerrainDefinition = {
    ...definition,
    heightsM: [...baseHeightsM],
    appearance: { ...definition.appearance },
  };
  for (const operation of operations) {
    next = applyTerrainSamples(next, terrainOperationEvaluator(operation, definition));
  }
  return { ...next, appearance: { ...next.appearance, authoring: { baseHeightsM: [...baseHeightsM], operations } } };
}

/** Cover all four image corners without cropping the existing Terrain or moving its pad. */
export function extendTerrainToMap(surface: ProjectTerrainSurface, map: {
  width: number;
  length: number;
  centerX: number;
  centerZ: number;
  rotationY: number;
}, metres: number): ProjectTerrainSurface {
  const { definition: d, placement: p } = surface;
  const angle = map.rotationY * Math.PI / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const delta = (p.rotationYDeg - map.rotationY) * Math.PI / 180;
  const a = Math.cos(delta);
  const b = Math.sin(delta);
  const x = p.centerXM - map.centerX * metres;
  const z = p.centerZM - map.centerZ * metres;
  const cx = (x * cos - z * sin) / p.scale;
  const cz = (x * sin + z * cos) / p.scale;
  const hx = (Math.abs(a) * d.widthM + Math.abs(b) * d.lengthM) / 2;
  const hz = (Math.abs(a) * d.lengthM + Math.abs(b) * d.widthM) / 2;
  const halfWidth = map.width * metres / (2 * p.scale);
  const halfLength = map.length * metres / (2 * p.scale);
  // Retain a small clearance when the source crosses an image edge so
  // the outer ring never intersects the original collider.
  const minX = Math.min(-halfWidth, cx - hx - .001);
  const maxX = Math.max(halfWidth, cx + hx + .001);
  const minZ = Math.min(-halfLength, cz - hz - .001);
  const maxZ = Math.max(halfLength, cz + hz + .001);
  const midX = (minX + maxX) / 2;
  const midZ = (minZ + maxZ) / 2;
  return {
    ...surface,
    placement: {
      ...p,
      centerXM: map.centerX * metres + (cos * midX + sin * midZ) * p.scale,
      centerZM: map.centerZ * metres + (cos * midZ - sin * midX) * p.scale,
      rotationYDeg: map.rotationY,
    },
    definition: {
      ...d,
      widthM: maxX - minX,
      lengthM: maxZ - minZ,
      mapEdges: {
        width: d.widthM,
        length: d.lengthM,
        offsetX: cx - midX,
        offsetZ: cz - midZ,
        cos: a,
        sin: b,
        original: p,
      },
    },
  };
}

/** Resolve only a pinned revision. Project maps never change the saved footprint. */
export function savedTerrainSurface(surface: ProjectTerrainSurface): ProjectTerrainSurface {
  const site = surface.definition.appearance.site;
  if (!site || surface.definition.mapEdges) return surface;
  const { perimeter, ...placement } = site;
  const source = {
    ...surface,
    placement: {
      ...surface.placement,
      ...placement,
    },
  };
  if (!perimeter) return source;
  return extendTerrainToMap(source, {
    centerX: perimeter.centerXM,
    centerZ: perimeter.centerZM,
    width: perimeter.widthM,
    length: perimeter.lengthM,
    rotationY: perimeter.rotationYDeg,
  }, 1);
}

// Runtime-only. The original grid and the existing authoring operations are
// the revision data. A perimeter stroke must also affect the shared old border.
interface SculptedSiteGrid {
  positions: number[];
  indices: number[];
  heightAt: (x: number, z: number) => number;
}

const siteGrids = new WeakMap<TerrainDefinition, SculptedSiteGrid | null>();

// Retain every source station exactly. The flat space between edits needs
// only one interval. Bound the added resolution independently of map size.
function siteAxis(size: number, count: number, center: number, halfSpan: number, spans: [number, number][]) {
  const coordinates = Array.from({ length: count }, (_, i) => (i / (count - 1) - .5) * size);
  const spacing = Math.min(.5, size / (count - 1));
  function extension(sign: number) {
    const distance = halfSpan + sign * center - size / 2;
    const steps = Math.min(192, Math.max(1, Math.ceil(distance / spacing - 1e-9)));
    const step = distance / steps;
    const values: number[] = [];
    for (let i = 1; i <= steps; i++) {
      const value = sign * (size / 2 + step * i);
      if (i === steps || spans.some(([low, high]) => value >= low - step && value <= high + step)) {
        values.push(value);
      }
    }
    return values;
  }
  const before = extension(-1).reverse();
  const values = before.concat(coordinates, extension(1));
  // The first and last stations of a stroke can have different neighbours.
  const spansM = values.map((value, i) => Math.max(value - (values[i - 1] ?? value), (values[i + 1] ?? value) - value));
  function interval(point: number) {
    let left = 0;
    let right = values.length - 1;
    while (right - left > 1) {
      const middle = (left + right) >> 1;
      if (values[middle] <= point) left = middle;
      else right = middle;
    }
    return left;
  }
  return {
    values,
    spansM,
    start: before.length,
    interval,
  };
}

function buildSculptedSiteGrid(d: TerrainDefinition): SculptedSiteGrid | null {
  const edge = d.mapEdges;
  const operations = d.appearance.authoring?.operations;
  if (!edge || !operations?.length) return null;
  const { cos, sin, offsetX, offsetZ, width, length } = edge;
  const sourceEdits = operations.map(operation => terrainOperationEvaluator(operation, d));
  const edits = sourceEdits.filter(edit =>
    edit.minX < -width / 2 || edit.maxX > width / 2 || edit.minZ < -length / 2 || edit.maxZ > length / 2);
  if (!edits.length) return null;
  const perimeterEdits = edits.filter(edit => edit.followPerimeter !== undefined);
  // The saved pad may once have been the outside edge. Replay only when a
  // grade needs the real map frame instead of that smaller rectangle.
  const base = perimeterEdits.length ? d.appearance.authoring?.baseHeightsM : undefined;

  const halfX = d.widthM / 2;
  const halfZ = d.lengthM / 2;
  const xs = siteAxis(width, d.columns, -cos * offsetX + sin * offsetZ,
    Math.abs(cos) * halfX + Math.abs(sin) * halfZ, edits.map(edit => [edit.minX, edit.maxX]));
  const zs = siteAxis(length, d.rows, -sin * offsetX - cos * offsetZ,
    Math.abs(sin) * halfX + Math.abs(cos) * halfZ, edits.map(edit => [edit.minZ, edit.maxZ]));
  const columns = xs.values.length;
  const positions: number[] = [];
  const indices: number[] = [];
  const cells = new Uint32Array((columns - 1) * (zs.values.length - 1) + 1);
  const vertices = new Int32Array(columns * zs.values.length).fill(-1);
  const outside = new Uint8Array(vertices.length);
  function sample(x: number, z: number, col: number, row: number, rim: boolean, sourceIndex = -1) {
    if (sourceIndex >= 0 && !base) return d.heightsM[sourceIndex];
    let height = sourceIndex >= 0 && base ? base[sourceIndex] : 0;
    const applicable = rim ? perimeterEdits : sourceIndex >= 0 ? sourceEdits : edits;
    for (const edit of applicable) {
      if (x < edit.minX || x > edit.maxX || z < edit.minZ || z > edit.maxZ) continue;
      height = edit.apply(height, x, z, xs.spansM[col], zs.spansM[row], rim);
    }
    return height;
  }
  // Source coordinates are local to the saved pad, clipping planes to the map.
  const distances = [
    (x: number, z: number) => halfX + (cos * x + sin * z + offsetX),
    (x: number, z: number) => halfX - (cos * x + sin * z + offsetX),
    (x: number, z: number) => halfZ + (-sin * x + cos * z + offsetZ),
    (x: number, z: number) => halfZ - (-sin * x + cos * z + offsetZ),
  ];
  for (let row = 0; row < zs.values.length; row++) {
    const z = zs.values[row];
    for (let col = 0; col < columns; col++) {
      const x = xs.values[col];
      const i = row * columns + col;
      const mx = cos * x + sin * z + offsetX;
      const mz = -sin * x + cos * z + offsetZ;
      outside[i] = (mx < -halfX ? 1 : mx > halfX ? 2 : 0) | (mz < -halfZ ? 4 : mz > halfZ ? 8 : 0);
      if (outside[i]) continue;
      const u = col - xs.start;
      const v = row - zs.start;
      const interior = u > 0 && u < d.columns - 1 && v > 0 && v < d.rows - 1;
      const rim = Math.abs(mx) >= halfX - 1e-8 || Math.abs(mz) >= halfZ - 1e-8;
      const height = sample(x, z, col, row, rim, interior ? v * d.columns + u : -1);
      vertices[i] = positions.length / 3;
      positions.push(x, height, z);
    }
  }

  // Every welded intersection needs the same grade as an ordinary rim
  // station. A zero-height cut vertex would create teeth along a sloping edge.
  const intersections = new Map<string, number>();
  function clipCell(corners: number[], mask: number) {
    let polygon = corners.map(i => ({
      x: xs.values[i % columns],
      z: zs.values[Math.floor(i / columns)],
      vertex: vertices[i],
    }));
    for (let side = 0; side < 4 && polygon.length; side++) {
      if (!(mask & (1 << side))) continue;
      const distance = distances[side];
      const clipped: typeof polygon = [];
      let a = polygon[polygon.length - 1];
      for (const b of polygon) {
        const da = distance(a.x, a.z);
        const db = distance(b.x, b.z);
        if ((da < 0) !== (db < 0)) {
          const t = da / (da - db);
          clipped.push({
            x: a.x + t * (b.x - a.x),
            z: a.z + t * (b.z - a.z),
            vertex: -1,
          });
        }
        if (db >= 0) clipped.push(b);
        a = b;
      }
      polygon = clipped;
    }
    const face = polygon.map(({ x, z, vertex }) => {
      if (vertex >= 0) return vertex;
      const key = Math.round(x * 1e8) + ',' + Math.round(z * 1e8);
      const existing = intersections.get(key);
      if (existing !== undefined) return existing;
      const index = positions.length / 3;
      const height = perimeterEdits.length ? sample(x, z, xs.interval(x), zs.interval(z), true) : 0;
      positions.push(x, height, z);
      intersections.set(key, index);
      return index;
    });
    for (let i = 2; i < face.length; i++) {
      const a = face[0] * 3;
      const b = face[i - 1] * 3;
      const c = face[i] * 3;
      const area = (positions[b + 2] - positions[a + 2]) * (positions[c] - positions[a])
        - (positions[b] - positions[a]) * (positions[c + 2] - positions[a + 2]);
      if (area > 1e-12) indices.push(face[0], face[i - 1], face[i]);
    }
  }

  let cell = 0;
  for (let row = 0; row < zs.values.length - 1; row++) {
    for (let col = 0; col < columns - 1; col++) {
      cells[cell++] = indices.length;
      const a = row * columns + col;
      const b = a + 1;
      const c = a + columns;
      const e = c + 1;
      if (outside[a] & outside[b] & outside[c] & outside[e]) continue;
      const mask = outside[a] | outside[b] | outside[c] | outside[e];
      if (mask) clipCell([a, c, e, b], mask);
      else indices.push(vertices[a], vertices[c], vertices[b], vertices[b], vertices[c], vertices[e]);
    }
  }
  cells[cell] = indices.length;

  // Use the same indexed triangles as rendering and physics, including cut cells.
  function heightAt(x: number, z: number) {
    const cell = zs.interval(z) * (columns - 1) + xs.interval(x);
    for (let i = cells[cell]; i < cells[cell + 1]; i += 3) {
      const a = indices[i] * 3;
      const b = indices[i + 1] * 3;
      const c = indices[i + 2] * 3;
      const bx = positions[b] - positions[a];
      const bz = positions[b + 2] - positions[a + 2];
      const cx = positions[c] - positions[a];
      const cz = positions[c + 2] - positions[a + 2];
      const dx = x - positions[a];
      const dz = z - positions[a + 2];
      const determinant = bx * cz - bz * cx;
      const u = (dx * cz - dz * cx) / determinant;
      const v = (dz * bx - dx * bz) / determinant;
      if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8) {
        return positions[a + 1] * (1 - u - v) + positions[b + 1] * u + positions[c + 1] * v;
      }
    }
    return 0;
  }
  return {
    positions,
    indices,
    heightAt,
  };
}

export function sculptedSiteGrid(definition: TerrainDefinition) {
  if (!definition.mapEdges || !definition.appearance.authoring?.operations.length) return null;
  const cached = siteGrids.get(definition);
  if (cached !== undefined) return cached;
  const grid = buildSculptedSiteGrid(definition);
  siteGrids.set(definition, grid);
  return grid;
}

// The original samples omit edits beyond the base grid. Read the same
// unscaled surface as the mesh for Admin and the Project DetailsCard.
export function terrainElevationRange(definition: TerrainDefinition) {
  const grid = sculptedSiteGrid(definition);
  const samples = grid ? grid.positions : definition.heightsM;
  let minimum = Infinity;
  let maximum = -Infinity;
  for (let i = grid ? 1 : 0; i < samples.length; i += grid ? 3 : 1) {
    minimum = Math.min(minimum, samples[i]);
    maximum = Math.max(maximum, samples[i]);
  }
  return {
    minimum,
    maximum,
  };
}

function siteHeightAt(d: TerrainDefinition, x: number, z: number) {
  const edge = d.mapEdges;
  const grid = sculptedSiteGrid(d);
  if (!edge || !grid) return undefined;
  const dx = x - edge.offsetX;
  const dz = z - edge.offsetZ;
  return grid.heightAt(dx * edge.cos - dz * edge.sin, dx * edge.sin + dz * edge.cos);
}

function sampleGrid(d: TerrainDefinition, x: number, z: number) {
  const e = d.mapEdges;
  if (!e) return [x / d.widthM + 0.5, z / d.lengthM + 0.5];
  const dx = x - e.offsetX;
  const dz = z - e.offsetZ;
  return [
    Math.min(1, Math.max(0, (dx * e.cos - dz * e.sin) / e.width + 0.5)),
    Math.min(1, Math.max(0, (dx * e.sin + dz * e.cos) / e.length + 0.5)),
  ];
}

export function terrainHeightAt(definition: TerrainDefinition, placement: TerrainPlacementDraft, xM: number, zM: number): number | null {
  const angle = placement.rotationYDeg * Math.PI / 180;
  const dx = xM - placement.centerXM;
  const dz = zM - placement.centerZM;
  const localX = (dx * Math.cos(angle) - dz * Math.sin(angle)) / placement.scale;
  const localZ = (dx * Math.sin(angle) + dz * Math.cos(angle)) / placement.scale;
  if (Math.abs(localX) > definition.widthM / 2 + 1e-8 || Math.abs(localZ) > definition.lengthM / 2 + 1e-8) return null;
  const siteHeight = siteHeightAt(definition, localX, localZ);
  if (siteHeight !== undefined) return siteHeight * placement.scale;
  const [u, v] = sampleGrid(definition, localX, localZ);
  // Clamp roundoff only after rejecting points past the actual map bounds.
  const gx = Math.min(1, Math.max(0, u)) * (definition.columns - 1);
  const gz = Math.min(1, Math.max(0, v)) * (definition.rows - 1);
  const col = Math.min(Math.floor(gx), definition.columns - 2);
  const row = Math.min(Math.floor(gz), definition.rows - 2);
  const fx = gx - col;
  const fz = gz - row;
  const a = definition.heightsM[row * definition.columns + col];
  const b = definition.heightsM[row * definition.columns + col + 1];
  const c = definition.heightsM[(row + 1) * definition.columns + col];
  const d = definition.heightsM[(row + 1) * definition.columns + col + 1];
  return (fx + fz <= 1 ? a + fx * (b - a) + fz * (c - a) : d + (1 - fx) * (c - d) + (1 - fz) * (b - d)) * placement.scale;
}

export function terrainPlacementLevel(surface: ProjectTerrainSurface, xM: number, zM: number, palette = surface.definition.appearance.elevationColors) {
  const { definition, placement } = surface;
  const height = terrainHeightAt(definition, placement, xM, zM);
  if (height === null) return null;
  const localHeight = height / placement.scale;
  const index = palette ? terrainLevelIndex(palette, localHeight) : -1;
  return {
    height,
    color: palette ? terrainElevationColor(palette, localHeight, definition.appearance.color) : definition.appearance.color,
    label: index === -2 ? 'Water' : index === -1 ? 'Terrain' : definition.appearance.elevationColors ? terrainBandNames[index] : 'Level ' + (index + 1),
  };
}

// A saved marker keeps its own height. Terrain can raise its initial Scene
// presentation, but never lower an intentionally elevated placement.
export function terrainSpawnFloorY(
  surface: ProjectTerrainSurface | null | undefined,
  metersPerSceneUnit: number,
  position: { x: number; y: number; z: number },
): number {
  if (!surface || !Number.isFinite(metersPerSceneUnit) || metersPerSceneUnit <= 0) return position.y;
  const terrainY = terrainHeightAt(
    surface.definition,
    surface.placement,
    position.x * metersPerSceneUnit,
    position.z * metersPerSceneUnit,
  );
  return terrainY === null ? position.y : Math.max(position.y, terrainY / metersPerSceneUnit);
}

export function terrainPlanCells(definition: TerrainDefinition, columns = 16, rows = 16) {
  const cells: { x: number; z: number; width: number; length: number; height: number }[] = [];
  const width = definition.widthM / columns;
  const length = definition.lengthM / rows;
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const x = -definition.widthM / 2 + column * width;
      const z = -definition.lengthM / 2 + row * length;
      const [u, v] = sampleGrid(definition, x + width / 2, z + length / 2);
      const sourceColumn = Math.round(u * (definition.columns - 1));
      const sourceRow = Math.round(v * (definition.rows - 1));
      cells.push({
        x,
        z,
        width,
        length,
        height: siteHeightAt(definition, x + width / 2, z + length / 2) ?? definition.heightsM[sourceRow * definition.columns + sourceColumn],
      });
    }
  }
  return cells;
}
