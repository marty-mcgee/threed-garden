import type { SensorGroup } from './sensor-group-core';

export async function saveProjectSensorGroup(
  projectId: string,
  group: SensorGroup,
  operation: 'upsert' | 'delete',
  signal?: AbortSignal,
): Promise<SensorGroup[]> {
  const response = await fetch('/api/project/sensor-groups?projectId=' + encodeURIComponent(projectId), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ operation, group }),
    signal,
  });
  const result = await response.json();
  if (!response.ok || !result.success || !Array.isArray(result.data)) {
    throw Error(result.error || 'Could not save Sensor Group.');
  }
  return result.data;
}
