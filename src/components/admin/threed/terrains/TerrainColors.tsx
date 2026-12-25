'use client';

import { useEffect, useRef, useState } from 'react';
import { TerrainHelp } from './TerrainHelp';
import { ThreeDColorPicker, type ColorCollection } from '@/components/threed/shared/ThreeDColorPicker';
import { TerrainLevelColors, type TerrainColorLevel } from '@/components/threed/terrains/TerrainLevelColors';
import { Input } from '@/components/ui/input';
import { defaultTerrainElevationColors, parseTerrainElevationColors, terrainBandNames, type TerrainElevationColors } from '@/libraries/services/threed/terrains/terrain-core';

const elevationFormat = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 4,
  roundingMode: 'trunc',
  useGrouping: false,
});

// Keep untouched values at full precision in the draft, including on color edits.
function displayElevation(value: string) {
  if (!/[eE]/.test(value)) return value.replace(/(\.\d{4})\d+$/, '$1');
  return elevationFormat.format(Number(value));
}

interface Props {
  collection: ColorCollection;
  surfaceColor: string;
  onSurfaceChange: (color: string) => void;
  minimum: number;
  maximum: number;
  display?: 'color' | 'height';
  settings?: TerrainElevationColors;
  retainedSettings?: TerrainElevationColors;
  disabled: boolean;
  onChange: (settings: TerrainElevationColors | undefined) => void;
  onPendingChange: (pending: boolean) => void;
}

export function TerrainColors({ collection, surfaceColor, onSurfaceChange, settings, retainedSettings, disabled, onChange, onPendingChange, minimum, maximum, display }: Props) {
  const palette = settings ?? retainedSettings;
  const [draft, setDraft] = useState(palette ?? defaultTerrainElevationColors());
  const [sea, setSea] = useState(String(draft.seaLevelM));
  const [thresholds, setThresholds] = useState(draft.bands.map(band => String(band.fromM)));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const switchUpdate = useRef<TerrainElevationColors | null>(null);
  useEffect(() => {
    if (palette && switchUpdate.current === palette) {
      switchUpdate.current = null;
      return;
    }
    switchUpdate.current = null;
    const next = palette ?? defaultTerrainElevationColors();
    setDraft(next);
    setSea(String(next.seaLevelM));
    setThresholds(next.bands.map(band => String(band.fromM)));
    setPending(false);
    onPendingChange(false);
    setError('');
  }, [palette, onPendingChange]);
  function toggleBand(index: number | null, enabled: boolean) {
    if (disabled || !settings) return;
    const update = (value: TerrainElevationColors): TerrainElevationColors => index === null ? {
      ...value,
      waterEnabled: enabled,
    } : {
      ...value,
      bands: value.bands.map((band, bandIndex) => bandIndex === index ? {
        ...band,
        enabled,
      } : band),
    };
    const next = update(settings);
    switchUpdate.current = next;
    setDraft(update(draft));
    onChange(next);
  }
  function preview(nextDraft = draft, nextSea = sea, nextThresholds = thresholds) {
    if (disabled || !settings) return;
    try {
      if (!nextSea.trim() || nextThresholds.some(value => !value.trim())) throw new Error('Enter every elevation threshold.');
      const next = parseTerrainElevationColors({
        ...nextDraft,
        seaLevelM: Number(nextSea),
        bands: nextDraft.bands.map((band, index) => ({
          ...band,
          fromM: Number(nextThresholds[index]),
        })),
      });
      switchUpdate.current = next;
      setDraft(next);
      onChange(next);
      setError('');
      setPending(false);
      onPendingChange(false);
    } catch (error) {
      setPending(true);
      onPendingChange(true);
      setError(error instanceof Error ? error.message : 'Invalid Terrain colors.');
    }
  }
  function changeThreshold(index: number, value: string) {
    // Shore width and Beach start describe the same boundary above Sea Level.
    const next = thresholds.map((current, thresholdIndex) => {
      if (index <= 1 && thresholdIndex === 0) return '0';
      if (thresholdIndex === (index === 0 ? 1 : index)) return value;
      return current;
    });
    setThresholds(next);
    preview(draft, sea, next);
  }
  const paletteFeedback = !settings ? 'Enable Elevation colors to edit these values.' : display === 'height' ? 'Height map overrides these colors. Select Terrain colors to see changes.' : '';
  function bandFeedback(index: number) {
    if (paletteFeedback) return paletteFeedback;
    if (draft.bands[index].enabled === false) return terrainBandNames[index] + ' is off; its saved color and threshold have no effect until enabled.';
    const start = Number(sea) + (index === 0 ? 0 : Number(thresholds[index]));
    const nextIndex = draft.bands.findIndex((band, bandIndex) => bandIndex > index && band.enabled !== false);
    const end = nextIndex >= 0 ? Number(sea) + Number(thresholds[nextIndex]) : Infinity;
    if (maximum < start || minimum >= end || maximum <= Number(sea)) return 'No current Terrain heights reach this band. Its values are retained for future height edits.';
    if (index === 0) return draft.bands[1].enabled === false
      ? 'Beach is off, so Shore extends to the next enabled band. Its width is retained and will apply when Beach is enabled.'
      : 'Shore always starts immediately above Sea Level. Width is its vertical height range in metres, ending where Beach starts. Editing Shore width or Beach from updates that shared boundary. Use a positive width below Shrub from. Valid changes preview immediately.';
    return index === 1 ? 'Beach starts this many metres above Sea Level, at the top of Shore. Editing this value also updates Shore width. Keep it positive and below Shrub from.' : 'Valid thresholds preview immediately. Keep them increasing; small changes may not cross a visible height sample.';
  }
  const waterFeedback = paletteFeedback || (draft.waterEnabled === false ? 'Water is off; enable it to see its color.' : minimum > draft.seaLevelM ? 'No current Terrain heights reach Water. Adjust Sea Level or the Terrain heights.' : 'Water color previews immediately at or below Sea Level.');
  const surfaceFeedback = display === 'height'
    ? 'Height map overrides palette colors. Switch Display to Terrain colors.'
    : settings
      ? 'Surface color is visible only where no enabled elevation band or Water supplies a color.'
      : 'Surface color previews immediately. Save Changes retains it.';

  function applyColor(id: TerrainColorLevel['id'], color: string) {
    if (id === 'surface') {
      onSurfaceChange(color);
      return;
    }
    const next = id === 'water' ? {
      ...draft,
      waterColor: color,
    } : {
      ...draft,
      bands: draft.bands.map((band, index) => index === id ? {
        ...band,
        color,
      } : band),
    };
    setDraft(next);
    preview(next);
  }

  function levelLabel({ id, name, enabled }: TerrainColorLevel) {
    const feedback = id === 'surface' ? surfaceFeedback : id === 'water' ? waterFeedback : bandFeedback(id);
    const label = <TerrainHelp content={feedback}>
      <span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">
        {id === 'surface' ? name + ' color' : id === 0 ? name + ' width' : name}
      </span>
    </TerrainHelp>;
    if (id === 'surface') return label;
    return <label className="flex min-w-0 items-center gap-1">
      <input type="checkbox" role="switch" aria-label={name + ' enabled'} checked={enabled}
        onChange={event => toggleBand(id === 'water' ? null : id, event.target.checked)} />
      {label}
    </label>;
  }

  const elevationToggle = <label className="flex items-center gap-2">
    <input type="checkbox" checked={Boolean(settings)}
      onChange={event => onChange(event.target.checked ? palette ?? defaultTerrainElevationColors() : undefined)} />
    <TerrainHelp content="Enable Elevation colors to edit the palette. Switch off to show Surface color, then back on to restore your levels. Save with Elevation colors on to keep them after reloading. Height map overrides these colors.">
      <span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Elevation colors</span>
    </TerrainHelp>
  </label>;
  const seaLevel = <label className="grid grid-cols-[1fr_6rem] items-center gap-1">
    <TerrainHelp content={paletteFeedback || 'Sea Level shifts all elevation bands, even when Water is off. Water colors ground at or below Sea Level without changing heights or physics. Shore starts just above it. Each threshold is measured in metres above Sea Level.'}>
      <span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Sea Level (m)</span>
    </TerrainHelp>
    <Input type="number" min="-1000" max="1000" step="0.0001" value={displayElevation(sea)} onChange={event => {
      const value = displayElevation(event.target.value);
      setSea(value);
      preview(draft, value);
    }} />
  </label>;
  const bandHeader = <div className="flex items-center justify-between text-[10px] text-muted-foreground">
    <TerrainHelp content="Continuous Terrain uses the height at each pixel. Square blocks use the height of each sample. Disabled bands keep their settings and fall back to the next enabled band below or the Surface color.">
      <span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Band / color</span>
    </TerrainHelp>
    <TerrainHelp content="Keep thresholds in increasing order. Shore width is the vertical rise from Sea Level to Beach. Editing either Shore width or Beach updates their shared boundary.">
      <span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Width / from (m)</span>
    </TerrainHelp>
  </div>;
  return <fieldset disabled={disabled} className="space-y-1">
    <TerrainLevelColors surfaceColor={surfaceColor} palette={draft} display={display}
      editor={{
        enabled: Boolean(settings),
        elevationToggle,
        seaLevel,
        bandHeader,
        label: levelLabel,
        picker: ({ id, name, color, enabled }) => <ThreeDColorPicker compact collection={collection}
          label={name + ' color'} color={color} disabled={disabled || (id !== 'surface' && (!settings || !enabled))}
          onApply={value => applyColor(id, value)} />,
        threshold: (index, name, enabled) => <label className="block">
          <span className="sr-only">{name} {index === 0 ? 'width' : 'from'} (m)</span>
          <Input type="number" min="0" max="2000" step="0.0001" disabled={!enabled}
            value={displayElevation(thresholds[index === 0 ? 1 : index])}
            onChange={event => changeThreshold(index, displayElevation(event.target.value))} />
        </label>,
      }} />
    {pending && <p role="status">{settings ? 'Correct invalid values before saving.' : 'Enable Elevation colors to correct invalid values before saving.'}</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
  </fieldset>;
}
