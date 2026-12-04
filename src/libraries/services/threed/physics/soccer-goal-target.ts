import { isProjectModelMovableBall } from '../models/project-model-instance-core';
import { readPhysicsSensorCuboids } from './sensor-cuboid-core';
import { readModelVolumeSensor } from './sensor-legacy-compat';

export type SoccerGoalDirection = 'towards' | 'away';
export type SoccerGoalReference = { ownerMarkerId: number; id: string };

export function validSoccerGoalReference(value: unknown): value is SoccerGoalReference {
  if (!value || typeof value !== 'object') return false;
  const goal = value as Partial<SoccerGoalReference>;
  return Number.isInteger(goal.ownerMarkerId) && Number(goal.ownerMarkerId) > 0 && Number(goal.ownerMarkerId) <= 2_147_483_647
    && typeof goal.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(goal.id);
}

export function readSoccerGoalSensors(markerType: string, input: unknown) {
  if (markerType !== 'models' || isProjectModelMovableBall(input)) return [];
  const metadata = input as Record<string, unknown> | null;
  const volume = metadata?.placementRole === 'environment' ? null : readModelVolumeSensor(metadata);
  const sensors = readPhysicsSensorCuboids(metadata).filter(sensor => sensor.id !== volume?.id);
  return [...sensors, ...(volume ? [volume] : [])].filter(sensor => sensor.behavior === 'counter' && sensor.detection === 'movable-ball');
}

export function soccerGoalColliderName({ ownerMarkerId, id }: SoccerGoalReference): string {
  return 'threed-sensor:' + ownerMarkerId + ':' + id;
}

export function findSceneSoccerGoal(goal: SoccerGoalReference, markers: readonly {
  id: string;
  type: string;
  data?: Record<string, unknown> | null;
  metadata?: unknown;
  isActive?: boolean;
  isVisible?: boolean;
}[], layers: ReadonlySet<string>, visible?: ReadonlySet<string>) {
  if (!layers.has('models')) return undefined;
  const owner = markers.find(marker => marker.type === 'models' && marker.isActive !== false && marker.isVisible !== false
    && (visible?.has(marker.id) ?? true) && Number(marker.data?.projectMarkerId ?? marker.data?.id) === goal.ownerMarkerId);
  return owner && readSoccerGoalSensors(owner.type, owner.metadata).find(sensor => sensor.id === goal.id);
}
