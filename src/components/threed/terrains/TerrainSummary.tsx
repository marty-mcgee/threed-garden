'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

import {
  savedTerrainSurface,
  terrainBandNames,
  terrainElevationRange,
  type ProjectTerrainSurface,
  type TerrainPlacementDraft,
} from '@/libraries/services/threed/terrains/terrain-core';
import { TerrainHeightMap, type TerrainHeightMapProps } from './TerrainHeightMap';
import { TerrainLevelColors } from './TerrainLevelColors';
import { formatTerrainMeasurement as format } from './terrain-measurement';

interface Props {
  surface: ProjectTerrainSurface;
  label?: string;
  latestRevision?: number | null;
  checkLatest?: boolean;
  savedPlacement?: TerrainPlacementDraft | null;
  children?: ReactNode;
  editor?: {
    id: number | null;
    revision: number | null;
    map: TerrainHeightMapProps;
  };
}

function LatestRevision({ id, revision }: { id: number; revision: number }) {
  const status = useRef<HTMLDivElement>(null);
  const [request, setRequest] = useState(0);
  const [latest, setLatest] = useState<number | null>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLatest(undefined);
    async function check() {
      try {
        const response = await fetch(`/api/threed/terrains?id=${id}&summary=true`, {
          cache: 'no-store',
          signal,
        });
        if (!response.ok) throw new Error();
        const { success, data } = await response.json();
        if (!success || data?.id !== id || !Number.isSafeInteger(data.revision) || data.revision < revision) throw new Error();
        if (!signal.aborted) setLatest(data.revision);
      } catch {
        if (!signal.aborted) setLatest(null);
      }
    }
    void check();
    // Recheck after editing the Terrain in a separate Admin tab.
    function refresh() {
      if (status.current?.getClientRects().length) setRequest(value => value + 1);
    }
    window.addEventListener('focus', refresh);
    return () => {
      controller.abort();
      window.removeEventListener('focus', refresh);
    };
  }, [id, revision, request]);

  return <div ref={status} className="flex flex-wrap items-center gap-1.5">
    <span role="status">{latest === undefined ? 'Checking latest revision…'
      : latest === null ? 'Latest revision unavailable'
        : <RevisionStatus latest={latest} revision={revision} />}</span>
    <button type="button" className="inline-flex size-6 items-center justify-center rounded border hover:bg-muted aria-disabled:opacity-50"
      onClick={() => { if (latest !== undefined) setRequest(value => value + 1); }} aria-disabled={latest === undefined}
      aria-label="Check latest Terrain revision" title="Check latest Terrain revision">
      <RefreshCw className="size-3" aria-hidden="true" />
    </button>
  </div>;
}

function RevisionStatus({ latest, revision }: { latest: number; revision: number }) {
  return latest > revision
    ? <span className="font-medium text-amber-800 dark:text-amber-300">Newer revision available · Latest {latest}</span>
    : <span className="text-muted-foreground">Latest revision {latest}</span>;
}

function SummaryRow({ title, children }: { title: string; children: ReactNode }) {
  return <div className="flex flex-wrap justify-between gap-x-2 gap-y-0.5">
    <dt className="text-muted-foreground">{title}</dt>
    <dd className="ml-auto text-right font-medium">{children}</dd>
  </div>;
}

/** The saved grid is measured before placement. The footprint and elevations are world metres. */
export function TerrainSummary({ surface, label, latestRevision, checkLatest, savedPlacement, children, editor }: Props) {
  const resolved = useMemo(() => savedTerrainSurface(surface), [surface]);
  const { definition, placement } = resolved;
  const { color, elevationColors: palette, style } = definition.appearance;
  const { mapEdges, widthM, lengthM, columns, rows } = definition;
  const { scale, centerXM, centerZM, rotationYDeg } = placement;
  const { minimum, maximum } = useMemo(() => terrainElevationRange(definition), [definition]);
  const id = editor ? editor.id : placement.terrainId;
  const revision = editor ? editor.revision : placement.terrainRevision;
  const draft = savedPlacement !== undefined && (!savedPlacement
    || savedPlacement.terrainId !== id || savedPlacement.terrainRevision !== revision
    || savedPlacement.threedId !== placement.threedId);
  const caption = label ?? (draft ? 'Project draft' : 'Assigned');
  const metres = (value: number) => format(value * scale);

  return <section aria-label={`${caption} Terrain`} className="min-w-0 space-y-2 text-xs leading-4">
    <div className="space-y-1">
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <strong className="min-w-0 break-words [overflow-wrap:anywhere]">{surface.name || 'Untitled Terrain'}{id && ` #${id}`}</strong>
        <span className="rounded border bg-muted/50 px-1.5 py-0.5 font-medium">{caption}{revision && ` · Revision ${revision}`}</span>
      </div>
      {draft && <p className="text-muted-foreground">
        {savedPlacement ? `Saved in Project · #${savedPlacement.terrainId} · Revision ${savedPlacement.terrainRevision}` : 'No Terrain saved in this Project'}
      </p>}
      {id && revision && (checkLatest
        ? <LatestRevision key={`${id}:${revision}`} id={id} revision={revision} />
        : latestRevision ? <RevisionStatus latest={latestRevision} revision={revision} /> : null)}
      {children}
    </div>
    <TerrainHeightMap key={`${id}:${revision}`} {...(editor?.map ?? { definition })} scale={scale} />
    <dl className="space-y-1 border-y border-foreground/10 py-2 tabular-nums">
      <SummaryRow title="Footprint">{metres(widthM)} × {metres(lengthM)} m</SummaryRow>
      <SummaryRow title="Base grid">{format(mapEdges?.width ?? widthM)} × {format(mapEdges?.length ?? lengthM)} m</SummaryRow>
      <SummaryRow title="Samples">{columns} × {rows}</SummaryRow>
      <SummaryRow title="Center X / Z">{format(centerXM)} / {format(centerZM)} m</SummaryRow>
      <SummaryRow title="Rotation / Scale">{format(rotationYDeg)}° / {format(scale)}×</SummaryRow>
      <SummaryRow title="Elevation">{metres(minimum)} to {metres(maximum)} m</SummaryRow>
    </dl>
    <div className="space-y-1.5">
      <h4 className="font-medium">Terrain Level Colors</h4>
      <TerrainLevelColors surfaceColor={color} palette={palette} display={style?.display} />
      {style?.display !== 'height' && <details>
        <summary className="cursor-pointer text-muted-foreground">Colors and thresholds</summary>
        <dl className="mt-1 space-y-1 tabular-nums">
          <SummaryRow title="Surface">{color}</SummaryRow>
          {palette && <>
            <SummaryRow title="Sea level">{metres(palette.seaLevelM)} m</SummaryRow>
            {palette.waterEnabled !== false && <SummaryRow title="Water">{palette.waterColor}</SummaryRow>}
            {palette.bands.map((band, index) => band.enabled !== false &&
              <SummaryRow key={index} title={terrainBandNames[index]}>
                {band.color} · from {metres(palette.seaLevelM + band.fromM)} m
              </SummaryRow>)}
          </>}
        </dl>
      </details>}
    </div>
  </section>;
}
