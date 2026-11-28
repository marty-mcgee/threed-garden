import { legacySensorArray, removeLegacyAttachedSensors, readModelVolumeSensor, withoutLegacySensorMetadata } from '../physics/sensor-legacy-compat';
import { readPhysicsSensorCuboids, validatePhysicsSensorCuboids } from '../physics/sensor-cuboid-core';
import { currentModelAssets, modelMarkerSnapshotData } from './model-snapshot-assets';
import type { ProjectThreeDMarkerRecord } from '@/libraries/types/map';

const MAX_INSTANCE_NAME_LENGTH = 120;
const MAX_POSITION = 1_000_000;
const MAX_ROTATION = 10_000;
const MIN_SCALE = 0.0001;
const MAX_SCALE = 10_000;
export const THREED_MODEL_PLACEMENT_EVENT = 'threed:model-placement';

export interface ThreeDModelPlacement {
  projectId: number;
  markerId: string;
  position: { x: number; y: number; z: number };
}

export type ProjectModelPlacementRole = 'object' | 'environment';
export type ProjectModelCollisionMode = 'box' | 'triangle-surface';
export type ProjectModelEffectiveCollisionMode =
  | 'ball'
  | 'box'
  | 'box-fallback'
  | 'triangle-regions'
  | 'triangle-surface';

export function isProjectModelEnvironment(metadata: unknown): boolean {
  return typeof metadata === 'object'
    && metadata !== null
    && !Array.isArray(metadata)
    && (metadata as Record<string, unknown>).placementRole === 'environment';
}

export function isProjectModelTransformLocked(metadata: unknown): boolean {
  return typeof metadata === 'object' && metadata !== null && !Array.isArray(metadata)
    && (metadata as Record<string, unknown>).transformLocked === true;
}

/** Environment placement remains deliberate; direct canvas gestures cannot move it. */
export function isProjectModelCanvasLocked(metadata: unknown): boolean {
  return isProjectModelTransformLocked(metadata) || isProjectModelEnvironment(metadata);
}

export class ProjectModelTransformLockedError extends Error {
  constructor() {
    super('Model placement is locked. Unlock the Model before editing its position, rotation or size.');
    this.name = 'ProjectModelTransformLockedError';
  }
}

interface ModelPlacementState {
  metadata?: unknown;
  data?: unknown;
  positionX?: unknown;
  positionY?: unknown;
  positionZ?: unknown;
}

/** Check the currently locked row, never a client's cached lock flag. */
export function assertProjectModelTransformUpdate(current: ModelPlacementState, update: UpdateProjectModelInstanceInput, runtimePosition = false): void {
  if (update.canvasEdit && isProjectModelCanvasLocked(current.metadata)) throw new ProjectModelTransformLockedError();
  if (!isProjectModelTransformLocked(current.metadata)) return;
  const data = current.data && typeof current.data === 'object' && !Array.isArray(current.data)
    ? current.data as Record<string, unknown> : {};
  const values = {
    positionX: Number(current.positionX ?? 0),
    positionY: Number(current.positionY ?? 0),
    positionZ: Number(current.positionZ ?? 0),
    rotationX: Number(data.rotationX ?? 0),
    rotationY: Number(data.rotationYInstance ?? 0),
    rotationZ: Number(data.rotationZ ?? 0),
    scaleMultiplier: Number(data.scaleMultiplier ?? 1),
  };
  for (const key of Object.keys(values) as (keyof typeof values)[]) {
    if (runtimePosition && key.startsWith('position')) continue;
    const requested = update[key];
    const tolerance = key.startsWith('position') ? .0005 : 1e-8;
    if (requested !== undefined && Math.abs(requested - values[key]) > tolerance) throw new ProjectModelTransformLockedError();
  }
}

/** Project Save preserves the server's lock and permits existing ball runtime positions. */
export function projectModelSnapshotLock(current: ModelPlacementState | undefined, snapshot: ModelPlacementState & { positionSource?: unknown }): Record<string, unknown> {
  const metadata = snapshot.metadata && typeof snapshot.metadata === 'object' && !Array.isArray(snapshot.metadata)
    ? { ...snapshot.metadata as Record<string, unknown> } : {};
  delete metadata.transformLocked;
  if (!current) return metadata;
  const data = snapshot.data && typeof snapshot.data === 'object' && !Array.isArray(snapshot.data)
    ? snapshot.data as Record<string, unknown> : {};
  assertProjectModelTransformUpdate(current, {
    positionX: Number(snapshot.positionX),
    positionY: Number(snapshot.positionY),
    positionZ: Number(snapshot.positionZ),
    rotationX: Number(data.rotationX ?? 0),
    rotationY: Number(data.rotationYInstance ?? 0),
    rotationZ: Number(data.rotationZ ?? 0),
    scaleMultiplier: Number(data.scaleMultiplier ?? 1),
  }, snapshot.positionSource === 'runtime' && isProjectModelMovableBall(current.metadata));
  const currentMetadata = current.metadata as Record<string, unknown> | null;
  if (typeof currentMetadata?.transformLocked === 'boolean') metadata.transformLocked = currentMetadata.transformLocked;
  return metadata;
}

export function isProjectModelMovableBall(metadata: unknown): boolean {
  return !isProjectModelEnvironment(metadata)
    && typeof metadata === 'object'
    && metadata !== null
    && !Array.isArray(metadata)
    && (metadata as Record<string, unknown>).physicsMode === 'ball';
}

export function resolveProjectModelCollisionMode(
  metadata: unknown,
  environment: boolean = isProjectModelEnvironment(metadata),
): ProjectModelCollisionMode {
  if (typeof metadata === 'object' && metadata !== null && !Array.isArray(metadata)) {
    const value = (metadata as Record<string, unknown>).collisionMode;
    if (value === 'box' || value === 'triangle-surface') return value;
  }
  // Preserve the released Environment surface/region policy while ordinary
  // Model instances retain their historical box default.
  return environment ? 'triangle-surface' : 'box';
}

export function resolveProjectModelEffectiveCollisionMode(input: {
  requestedMode: ProjectModelCollisionMode;
  isEnvironment: boolean;
  isMovableBall: boolean;
  surfaceReady: boolean;
  regionsReady: boolean;
}): ProjectModelEffectiveCollisionMode {
  if (input.isMovableBall) return 'ball';
  if (input.requestedMode === 'box') return 'box';
  if (input.surfaceReady) return 'triangle-surface';
  if (input.isEnvironment && input.regionsReady) return 'triangle-regions';
  return 'box-fallback';
}

export function isProjectModelStationaryCollisionReady(input: {
  requestedMode: ProjectModelCollisionMode;
  isEnvironment: boolean;
  hasModelFile: boolean;
  loadFailed: boolean;
  visualSettled: boolean;
  hasBounds: boolean;
  hasGeometryAudit: boolean;
  hasSurface: boolean;
  hasRegions: boolean;
  hasCollisionPreview: boolean;
}): boolean {
  if (input.loadFailed || !input.hasModelFile) return true;
  if (!input.visualSettled) return false;
  if (input.requestedMode === 'box') return input.hasBounds;
  if (input.isEnvironment) {
    return input.hasSurface || input.hasRegions || input.hasCollisionPreview;
  }
  return input.hasGeometryAudit && input.hasBounds;
}

export class ProjectModelInstanceInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProjectModelInstanceInputError';
  }
}

function requireRecord(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ProjectModelInstanceInputError('Invalid request body');
  }
  return value as Record<string, unknown>;
}

function requirePositiveId(value: unknown, field: string): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw new ProjectModelInstanceInputError(`Invalid ${field}`);
  }
  return parsed;
}

function readBoundedNumber(
  value: unknown,
  field: string,
  minimum: number,
  maximum: number,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < minimum || parsed > maximum) {
    throw new ProjectModelInstanceInputError(`Invalid ${field}`);
  }
  return parsed;
}

function readOptionalName(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') {
    throw new ProjectModelInstanceInputError('Invalid instanceName');
  }
  const name = value.trim();
  if (name.length > MAX_INSTANCE_NAME_LENGTH) {
    throw new ProjectModelInstanceInputError('Invalid instanceName');
  }
  return name || null;
}

function readOptionalBoolean(value: unknown, field: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') {
    throw new ProjectModelInstanceInputError(`Invalid ${field}`);
  }
  return value;
}

function readOptionalMetadata(value: unknown): Record<string, unknown> | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new ProjectModelInstanceInputError('Invalid metadata');
  }
  const metadata = value as Record<string, unknown>;
  readOptionalBoolean(metadata.transformLocked, 'transformLocked');
  if (metadata.physicsVolumeSensor !== undefined && metadata.physicsVolumeSensor !== false && !readModelVolumeSensor(metadata)) {
    throw new ProjectModelInstanceInputError('Invalid physicsVolumeSensor');
  }
  const configured = metadata.physicsSensorCuboids ?? legacySensorArray(metadata);
  if (configured !== undefined) {
    const parsed = validatePhysicsSensorCuboids(configured);
    if (!parsed.success) throw new ProjectModelInstanceInputError(parsed.error);
    return { ...removeLegacyAttachedSensors(metadata), physicsSensorCuboids: parsed.sensors };
  }
  return metadata;
}

function readOptionalPlacementRole(value: unknown): ProjectModelPlacementRole | undefined {
  if (value === undefined) return undefined;
  if (value !== 'object' && value !== 'environment') {
    throw new ProjectModelInstanceInputError('Invalid placementRole');
  }
  return value;
}

function readOptionalCollisionMode(value: unknown): ProjectModelCollisionMode | undefined {
  if (value === undefined) return undefined;
  if (value !== 'box' && value !== 'triangle-surface') {
    throw new ProjectModelInstanceInputError('Invalid collisionMode');
  }
  return value;
}

export interface CreateProjectModelInstanceInput {
  projectId: number;
  threedId: number;
  modelId: number;
  copyFromMarkerId?: number;
  instanceName: string | null;
  positionX: number;
  positionY: number;
  positionZ: number;
  rotationX: number;
  rotationY: number;
  rotationZ: number;
  scaleMultiplier: number;
  isVisible: boolean;
  isActive: boolean;
  metadata: Record<string, unknown>;
  placementRole: ProjectModelPlacementRole;
}

export function parseCreateProjectModelInstance(value: unknown): CreateProjectModelInstanceInput {
  const body = requireRecord(value);
  return {
    projectId: requirePositiveId(body.projectId, 'projectId'),
    threedId: requirePositiveId(body.threedId, 'threedId'),
    modelId: requirePositiveId(body.modelId, 'modelId'),
    ...(body.copyFromMarkerId === undefined ? {} : {
      copyFromMarkerId: requirePositiveId(body.copyFromMarkerId, 'copyFromMarkerId'),
    }),
    instanceName: readOptionalName(body.instanceName),
    positionX: readBoundedNumber(body.positionX ?? 0, 'positionX', -MAX_POSITION, MAX_POSITION),
    positionY: readBoundedNumber(body.positionY ?? 0, 'positionY', -MAX_POSITION, MAX_POSITION),
    positionZ: readBoundedNumber(body.positionZ ?? 0, 'positionZ', -MAX_POSITION, MAX_POSITION),
    rotationX: readBoundedNumber(body.rotationX ?? 0, 'rotationX', -MAX_ROTATION, MAX_ROTATION),
    rotationY: readBoundedNumber(body.rotationY ?? 0, 'rotationY', -MAX_ROTATION, MAX_ROTATION),
    rotationZ: readBoundedNumber(body.rotationZ ?? 0, 'rotationZ', -MAX_ROTATION, MAX_ROTATION),
    scaleMultiplier: readBoundedNumber(
      body.scaleMultiplier ?? 1,
      'scaleMultiplier',
      MIN_SCALE,
      MAX_SCALE,
    ),
    isVisible: readOptionalBoolean(body.isVisible, 'isVisible') ?? true,
    isActive: readOptionalBoolean(body.isActive, 'isActive') ?? true,
    metadata: readOptionalMetadata(body.metadata) ?? {},
    placementRole: readOptionalPlacementRole(body.placementRole) ?? 'object',
  };
}

/** Retain the saved placement's parameters. Identity and render resources are rebuilt for the copy. */
export function readProjectModelCopySettings(source: { data: unknown; metadata: unknown }) {
  const saved = source.data && typeof source.data === 'object' && !Array.isArray(source.data)
    ? source.data as Record<string, unknown> : {};
  const savedMetadata = source.metadata && typeof source.metadata === 'object' && !Array.isArray(source.metadata)
    ? source.metadata as Record<string, unknown> : {};
  const data = modelMarkerSnapshotData(saved);
  for (const key of [
    ...Object.keys(currentModelAssets(undefined)),
    'id',
    'projectMarkerId',
    'instanceId',
    'markerId',
    'modelId',
    'instanceName',
    'placementRevision',
    'positionX',
    'positionY',
    'positionZ',
    'latitude',
    'longitude',
    'altitude',
  ]) {
    delete data[key];
  }

  const metadata = withoutLegacySensorMetadata(savedMetadata);
  delete metadata.assemblyPlacement;
  delete metadata.savedAt;
  delete metadata.positionSource;
  if (!Array.isArray(metadata.physicsSensorCuboids) && legacySensorArray(savedMetadata) !== undefined) {
    metadata.physicsSensorCuboids = readPhysicsSensorCuboids(savedMetadata);
  }
  if (metadata.physicsVolumeSensor === true || metadata.physicsVolumeSensor === undefined) {
    const volumeSensor = readModelVolumeSensor(savedMetadata);
    if (volumeSensor) metadata.physicsVolumeSensor = volumeSensor;
  }

  const isEnvironment = isProjectModelEnvironment(metadata);
  return {
    data,
    placementRole: isEnvironment ? 'environment' : 'object',
    metadata: {
      ...metadata,
      collisionMode: resolveProjectModelCollisionMode(metadata, isEnvironment),
    },
  };
}

export function createProjectModelCopyRequest(
  projectId: number,
  source: ProjectThreeDMarkerRecord,
  markers: readonly ProjectThreeDMarkerRecord[],
  footprintWidth: number,
): Pick<CreateProjectModelInstanceInput, 'projectId' | 'threedId' | 'modelId' | 'instanceName' | 'positionX' | 'positionY' | 'positionZ'>
  & { copyFromMarkerId: number } {
  if (source.markerType !== 'models') {
    throw new ProjectModelInstanceInputError('Choose a placed Model to duplicate.');
  }
  const x = Number(source.positionX);
  const z = Number(source.positionZ);
  const step = Math.max(1, footprintWidth + 0.5);
  const occupied = markers.filter(marker => marker.markerType === 'models' && Math.abs(Number(marker.positionZ) - z) < 0.001);
  let copyX = NaN;
  for (let slot = 1; slot <= occupied.length + 1; slot++) {
    const available = [x + slot * step, x - slot * step].find(candidate =>
      Math.abs(candidate) <= MAX_POSITION && occupied.every(marker => Math.abs(Number(marker.positionX) - candidate) >= step - 0.001),
    );
    if (available === undefined) continue;
    copyX = available;
    break;
  }
  if (!Number.isFinite(copyX)) throw new ProjectModelInstanceInputError('No space beside this Model. Move the Model and try again.');
  const suffix = ' (Copy)';
  return {
    projectId,
    threedId: requirePositiveId(source.threedId, 'threedId'),
    modelId: source.sourceAssetId,
    copyFromMarkerId: requirePositiveId(source.id, 'copyFromMarkerId'),
    instanceName: (source.name.trim() || 'Model').slice(0, MAX_INSTANCE_NAME_LENGTH - suffix.length) + suffix,
    positionX: copyX,
    positionY: readBoundedNumber(source.positionY, 'positionY', -MAX_POSITION, MAX_POSITION),
    positionZ: readBoundedNumber(source.positionZ, 'positionZ', -MAX_POSITION, MAX_POSITION),
  };
}

export interface UpdateProjectModelInstanceInput {
  transformLocked?: boolean;
  canvasEdit?: boolean;
  instanceName?: string | null;
  positionX?: number;
  positionY?: number;
  positionZ?: number;
  rotationX?: number;
  rotationY?: number;
  rotationZ?: number;
  scaleMultiplier?: number;
  isVisible?: boolean;
  isActive?: boolean;
  metadata?: Record<string, unknown>;
  placementRole?: ProjectModelPlacementRole;
  collisionMode?: ProjectModelCollisionMode;
}

export function parseUpdateProjectModelInstance(value: unknown): UpdateProjectModelInstanceInput {
  const body = requireRecord(value);
  const update: UpdateProjectModelInstanceInput = {};

  if ('transformLocked' in body) update.transformLocked = readOptionalBoolean(body.transformLocked, 'transformLocked');
  if ('canvasEdit' in body) update.canvasEdit = readOptionalBoolean(body.canvasEdit, 'canvasEdit');

  if ('instanceName' in body) update.instanceName = readOptionalName(body.instanceName);
  if ('positionX' in body) update.positionX = readBoundedNumber(body.positionX, 'positionX', -MAX_POSITION, MAX_POSITION);
  if ('positionY' in body) update.positionY = readBoundedNumber(body.positionY, 'positionY', -MAX_POSITION, MAX_POSITION);
  if ('positionZ' in body) update.positionZ = readBoundedNumber(body.positionZ, 'positionZ', -MAX_POSITION, MAX_POSITION);
  if ('rotationX' in body) update.rotationX = readBoundedNumber(body.rotationX, 'rotationX', -MAX_ROTATION, MAX_ROTATION);
  if ('rotationY' in body) update.rotationY = readBoundedNumber(body.rotationY, 'rotationY', -MAX_ROTATION, MAX_ROTATION);
  if ('rotationZ' in body) update.rotationZ = readBoundedNumber(body.rotationZ, 'rotationZ', -MAX_ROTATION, MAX_ROTATION);
  if ('scaleMultiplier' in body) update.scaleMultiplier = readBoundedNumber(body.scaleMultiplier, 'scaleMultiplier', MIN_SCALE, MAX_SCALE);
  if ('isVisible' in body) update.isVisible = readOptionalBoolean(body.isVisible, 'isVisible');
  if ('isActive' in body) update.isActive = readOptionalBoolean(body.isActive, 'isActive');
  if ('metadata' in body) {
    update.metadata = readOptionalMetadata(body.metadata);
    if (update.metadata && 'transformLocked' in update.metadata) {
      throw new ProjectModelInstanceInputError('Use the Model Lock/Unlock control to change transformLocked');
    }
    if (update.metadata && 'collisionMode' in update.metadata) {
      update.collisionMode = readOptionalCollisionMode(update.metadata.collisionMode);
    }
  }
  if ('placementRole' in body) update.placementRole = readOptionalPlacementRole(body.placementRole);
  if ('collisionMode' in body) update.collisionMode = readOptionalCollisionMode(body.collisionMode);

  if (Object.keys(update).length === 0) {
    throw new ProjectModelInstanceInputError('No supported fields to update');
  }
  return update;
}
