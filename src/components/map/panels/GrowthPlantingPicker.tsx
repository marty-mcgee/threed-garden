'use client';

import type { RuntimeMarker } from '@/libraries/types/map';

export function GrowthPlantingPicker({ markers, onOpen, disabled }: {
  markers: readonly RuntimeMarker[];
  onOpen: (marker: RuntimeMarker) => void;
  disabled?: boolean;
}) {
  const plants = markers.filter(marker => marker.type === 'plantings' && marker.isActive !== false && marker.isVisible !== false);
  return (
    <label className="block space-y-1 text-xs">
      <span>Plant Growth Scenario (local)</span>
      <select className="h-8 w-full rounded-md border bg-background px-2 text-xs"
        disabled={disabled || !plants.length} value="" onChange={event => {
          const target = plants.find(marker => marker.id === event.target.value);
          if (target) onOpen(target);
        }}>
        <option value="">{plants.length ? 'Choose a Planting to preview' : 'No visible Plantings'}</option>
        {plants.map(marker => (
          <option key={marker.id} value={marker.id}>{marker.name} · {marker.id}</option>
        ))}
      </select>
    </label>
  );
}
