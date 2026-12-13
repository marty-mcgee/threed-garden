import type { RuntimeMarker } from '@/libraries/types/map';

export function physicsSensorOwnerId(marker: RuntimeMarker): number | null {
  const type = String(marker.type ?? '').trim().toLowerCase();
  const data = marker.data || marker.metadata?.data || marker.metadata;
  const source = marker.metadata?.source;
  let id: number;
  if (type === 'model' || type === 'models') {
    if (source !== 'project-marker') return null;
    id = Number(data?.instanceId);
  } else {
    if (source !== 'project-marker' && source !== 'project-snapshot') return null;
    if (!['bed', 'beds', 'planting', 'plantings', 'threed_plantings', 'farmbot', 'farmbots', 'threed_farmbots'].includes(type)) return null;
    id = Number(data?.projectMarkerId);
  }
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
