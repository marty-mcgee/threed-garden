import type { ReactNode } from 'react';
import { terrainBandNames, type TerrainElevationColors, type TerrainStyle } from '@/libraries/services/threed/terrains/terrain-core';

export interface TerrainColorLevel {
  id: 'surface' | 'water' | number;
  name: string;
  color: string;
  enabled: boolean;
}

interface PaletteEditor {
  enabled: boolean;
  elevationToggle: ReactNode;
  seaLevel: ReactNode;
  bandHeader: ReactNode;
  label: (level: TerrainColorLevel) => ReactNode;
  picker: (level: TerrainColorLevel) => ReactNode;
  threshold: (index: number, name: string, enabled: boolean) => ReactNode;
}

interface Props {
  surfaceColor: string;
  palette?: TerrainElevationColors;
  display?: TerrainStyle['display'];
  editor?: PaletteEditor;
}

/** One palette order and color source. Only Admin supplies controls and retained drafts. */
export function TerrainLevelColors({ surfaceColor, palette, display, editor }: Props) {
  if (!editor && display === 'height') return <p>Height map is active in Admin Terrains.</p>;

  function row(id: TerrainColorLevel['id'], name: string, color: string, enabled = true) {
    if (!editor && !enabled) return null;
    const level = {
      id,
      name,
      color,
      enabled,
    };
    return <div key={id} data-terrain-level={name} role={editor ? undefined : 'listitem'}
      title={editor ? undefined : color} className={!editor
      ? 'flex min-w-0 items-center gap-1.5'
      : typeof id === 'number'
        ? 'grid grid-cols-[minmax(0,1fr)_2.5rem_5rem] items-center gap-1 border-t py-1'
        : 'flex items-center justify-between gap-1'}>
      {editor ? <>
        {editor.label(level)}
        {editor.picker(level)}
        {typeof id === 'number' && editor.threshold(id, name, enabled)}
      </> : <>
        <span aria-hidden="true" className="h-4 w-5 shrink-0 rounded-sm border border-foreground/25"
          style={{ backgroundColor: color }} />
        <span>{name}<span className="sr-only"> {color}</span></span>
      </>}
    </div>;
  }

  const elevations = palette && <>
    {editor?.seaLevel}
    {row('water', 'Water', palette.waterColor, palette.waterEnabled !== false)}
    {editor?.bandHeader}
    {palette.bands.map((band, index) => row(index, terrainBandNames[index], band.color, band.enabled !== false))}
  </>;
  return <div role={editor ? undefined : 'list'} className={editor ? 'space-y-1' : 'grid grid-cols-[repeat(auto-fit,minmax(4.8rem,1fr))] gap-2'}>
    {row('surface', 'Surface', surfaceColor)}
    {editor?.elevationToggle}
    {editor
      ? <fieldset disabled={!editor.enabled} className="space-y-1">{elevations}</fieldset>
      : elevations}
  </div>;
}
