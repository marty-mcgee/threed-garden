export const terrainBandNames = [
  'Shore',
  'Beach',
  'Shrub',
  'Forest',
  'Stone',
  'Snow',
] as const;

export const maxTerrainGridSize = 257;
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
        color: '#efb28f',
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
        color: '#e4edf2',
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

// Session-only planting guide for Terrains without an authored palette.
export function terrainLevelPreview(definition: TerrainDefinition): TerrainElevationColors {
  if (definition.appearance.elevationColors) return definition.appearance.elevationColors;
  let low = Infinity;
  let high = -Infinity;
  for (const height of definition.heightsM) {
    low = Math.min(low, height);
    high = Math.max(high, height);
  }
  const step = Math.max((high - low) / terrainBandNames.length, .001);
  const colors = [
    '#435d35',
    '#536c39',
    '#637d45',
    '#697f42',
    '#6f8145',
    '#738146',
  ];
  const seaLevelM = Math.max(-1000, low - .0001);
  return {
    seaLevelM,
    waterEnabled: false,
    waterColor: '#00a9ff',
    bands: colors.map((color, index) => ({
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

export interface TerrainDefinition {
  formatVersion: 1;
  widthM: number;
  lengthM: number;
  columns: number;
  rows: number;
  heightsM: number[];
  appearance: {
    color: string;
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
  for (let column = 0; column < columns; column++) {
    if (heightsM[column] !== 0 || heightsM[(rows - 1) * columns + column] !== 0) throw new TerrainInputError('Terrain border must meet flat ground at zero height.');
  }
  for (let row = 0; row < rows; row++) {
    if (heightsM[row * columns] !== 0 || heightsM[row * columns + columns - 1] !== 0) throw new TerrainInputError('Terrain border must meet flat ground at zero height.');
  }
  const appearance = object(input.appearance);
  if (Object.keys(appearance).some(key => key !== 'style' && key !== 'noiseRecipe' && key !== 'color' && key !== 'authoring' && key !== 'generation' && key !== 'elevationColors' && key !== 'previewCamera' && key !== 'editorPanels' && key !== 'brushSettings') || typeof appearance.color !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(appearance.color)) {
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
    if (drawing.fillArea !== undefined && typeof drawing.fillArea !== 'boolean') throw new TerrainInputError('Invalid filled plateau option.');
    if (drawing.fillArea) {
      if (drawing.mode !== 'freeform' || drawing.startHeightM !== drawing.endHeightM) throw new TerrainInputError('Filled plateaus require a freeform boundary and one elevation.');
      validatePlateau(points);
    }
    return { type: 'path', drawing: {
      id: drawing.id,
      mode: drawing.mode,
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
  if (![xM, zM, radiusM, changeM].every(Number.isFinite) || radiusM <= 0 || radiusM > 1000 || Math.abs(changeM) > 1000) {
    throw new TerrainInputError('Invalid Terrain brush.');
  }
  const heightsM = definition.heightsM.map((height, index) => {
    const column = index % definition.columns;
    const row = Math.floor(index / definition.columns);
    if (column === 0 || row === 0 || column === definition.columns - 1 || row === definition.rows - 1) return 0;
    const x = (column / (definition.columns - 1) - 0.5) * definition.widthM;
    const z = (row / (definition.rows - 1) - 0.5) * definition.lengthM;
    const distance = Math.hypot(x - xM, z - zM);
    if (distance >= radiusM) return height;
    const falloff = (1 + Math.cos(Math.PI * distance / radiusM)) / 2;
    return Number(Math.max(-1000, Math.min(1000, height + changeM * falloff)).toFixed(4));
  });
  return { ...definition, heightsM };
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
  validateTerrainShape(radiusM, feather, [startHeightM, endHeightM, ...path.flatMap(point => [point.xM, point.zM])]);
  if (path.length < 2 || path.length > 256) throw new TerrainInputError('Draw a path with 2 to 256 points.');
  if (fillArea) {
    validatePlateau(path);
    if (startHeightM !== endHeightM) throw new TerrainInputError('A filled plateau requires one elevation.');
    path = [...path, path[0]];
  }
  const lengths = [0];
  for (let index = 1; index < path.length; index++) {
    lengths.push(lengths[index - 1] + Math.hypot(path[index].xM - path[index - 1].xM, path[index].zM - path[index - 1].zM));
  }
  const totalLength = lengths.at(-1) ?? 0;
  if (totalLength < 0.01) throw new TerrainInputError('Draw a longer Terrain path.');
  const heightsM = definition.heightsM.map((height, index) => {
    const column = index % definition.columns;
    const row = Math.floor(index / definition.columns);
    if (column === 0 || row === 0 || column === definition.columns - 1 || row === definition.rows - 1) return 0;
    const x = (column / (definition.columns - 1) - 0.5) * definition.widthM;
    const z = (row / (definition.rows - 1) - 0.5) * definition.lengthM;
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
    const target = startHeightM + (endHeightM - startHeightM) * nearestProgress;
    return weight === 0 ? height : Number((height + (target - height) * weight).toFixed(4));
  });
  return { ...definition, heightsM };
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
    if (operation.type === 'brush') {
      next = sculptTerrainDefinition(next, operation.stroke.xM, operation.stroke.zM, operation.stroke.radiusM, operation.stroke.changeM);
    } else {
      const drawing = operation.drawing;
      next = shapeTerrainPathDefinition(next, drawing.points, drawing.radiusM, drawing.startHeightM, drawing.endHeightM, drawing.feather, drawing.fillArea);
    }
  }
  return { ...next, appearance: { ...next.appearance, authoring: { baseHeightsM: [...baseHeightsM], operations } } };
}

export function terrainHeightAt(definition: TerrainDefinition, placement: TerrainPlacementDraft, xM: number, zM: number): number | null {
  const angle = placement.rotationYDeg * Math.PI / 180;
  const dx = xM - placement.centerXM;
  const dz = zM - placement.centerZM;
  const localX = (dx * Math.cos(angle) - dz * Math.sin(angle)) / placement.scale;
  const localZ = (dx * Math.sin(angle) + dz * Math.cos(angle)) / placement.scale;
  const u = localX / definition.widthM + 0.5;
  const v = localZ / definition.lengthM + 0.5;
  if (u < 0 || u > 1 || v < 0 || v > 1) return null;
  const gx = u * (definition.columns - 1);
  const gz = v * (definition.rows - 1);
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
      const sourceColumn = Math.round((column + 0.5) * (definition.columns - 1) / columns);
      const sourceRow = Math.round((row + 0.5) * (definition.rows - 1) / rows);
      cells.push({ x, z, width, length, height: definition.heightsM[sourceRow * definition.columns + sourceColumn] });
    }
  }
  return cells;
}
