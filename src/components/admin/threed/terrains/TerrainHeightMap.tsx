'use client';

import { memo, useId, useMemo } from 'react';
import { terrainPlanCells, type TerrainDefinition, type TerrainDrawing } from '@/libraries/services/threed/terrains/terrain-core';
import { formatTerrainMeasurement } from './terrain-preview';

interface Props {
  definition: TerrainDefinition;
  straightGrade?: Pick<TerrainDrawing, 'radiusM' | 'feather' | 'points'> & {
    squareEnds: boolean;
    outline?: TerrainDrawing['outline'];
    perimeterSides?: boolean[];
  };
}

export function heightCells(definition: TerrainDefinition, resolution = 128) {
  const { widthM, lengthM, mapEdges } = definition;
  const samplesPerMetre = resolution / Math.max(widthM, lengthM);
  const limit = resolution > 128 ? resolution : 65;
  const columns = mapEdges ? Math.max(1, Math.round(widthM * samplesPerMetre)) : Math.min(definition.columns, limit);
  const rows = mapEdges ? Math.max(1, Math.round(lengthM * samplesPerMetre)) : Math.min(definition.rows, limit);
  const heights = mapEdges
    ? terrainPlanCells(definition, columns, rows).map(cell => cell.height)
    : Array.from({ length: rows * columns }, (_, index) => {
      const col = Math.round((index % columns) * (definition.columns - 1) / (columns - 1));
      const row = Math.round(Math.floor(index / columns) * (definition.rows - 1) / (rows - 1));
      return definition.heightsM[row * definition.columns + col];
    });
  const peak = heights.reduce((max, height) => Math.max(max, Math.abs(height)), 1);
  const colors = heights.map(height => `hsl(${height >= 0 ? 105 : 40} 38% ${Math.round(43 + height / peak * 18)}%)`);

  // Merge adjacent cells of the same shade, especially on flat extensions.
  const strips = [];
  for (let row = 0; row < rows; row++) {
    const offset = row * columns;
    let start = 0;
    for (let end = 1; end <= columns; end++) {
      if (end < columns && colors[offset + start] === colors[offset + end]) continue;
      strips.push(<rect key={offset + start} x={start} y={row} width={end - start} height={1} fill={colors[offset + start]} />);
      start = end;
    }
  }
  return <g transform={`translate(${-widthM / 2} ${-lengthM / 2}) scale(${widthM / columns} ${lengthM / rows})`} shapeRendering="crispEdges">
    {strips}
  </g>;
}

function gradeFootprint(edge: TerrainDefinition['mapEdges'], straightGrade: Props['straightGrade'], clipId: string) {
  if (!straightGrade || straightGrade.points.length !== 2) return null;
  const { radiusM, feather, squareEnds, outline, points: [start, end] } = straightGrade;
  const dx = end.xM - start.xM;
  const dz = end.zM - start.zM;
  const distance = Math.hypot(dx, dz);
  if (!Number.isFinite(distance) || distance === 0 || !Number.isFinite(radiusM) || radiusM <= 0
    || !Number.isFinite(feather) || feather < 0 || feather > 1) return null;

  // Drawing points are grid-local metres. The height cells use the perimeter's axes.
  const transform = edge && `matrix(${edge.cos} ${-edge.sin} ${edge.sin} ${edge.cos} ${edge.offsetX} ${edge.offsetZ})`;
  const axis = `translate(${start.xM} ${start.zM}) rotate(${Math.atan2(dz, dx) * 180 / Math.PI})`;
  if (outline) {
    if (outline.length < 3 || outline.length > 16 || outline.some(({ along, across }) =>
      !Number.isFinite(along) || along < 0 || along > 1 || !Number.isFinite(across) || Math.abs(across) > 1)) return null;
    const points = outline.map(({ along, across }) => `${along * distance},${across * radiusM}`).join(' ');
    return <g transform={transform} pointerEvents="none">
      <g transform={axis}>
        <polygon points={points} fill="#67e8f9" fillOpacity={0.4} stroke="#a5f3fc" strokeWidth={1.5}
          strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        <clipPath id={clipId}><polygon points={points} /></clipPath>
        <line x2={distance} stroke="#facc15" strokeWidth={2} vectorEffect="non-scaling-stroke" clipPath={`url(#${clipId})`} />
      </g>
    </g>;
  }
  const inner = radiusM * (1 - feather);
  const top = straightGrade.perimeterSides?.[0] ? radiusM : inner;
  const bottom = straightGrade.perimeterSides?.[2] ? radiusM : inner;
  const outerCap = squareEnds ? 0 : radiusM;
  const innerCap = squareEnds ? 0 : inner;
  const bands = <g strokeLinecap={squareEnds ? 'butt' : 'round'}>
    <rect x={squareEnds ? 0 : -outerCap} y={-radiusM} width={distance + 2 * outerCap} height={2 * radiusM} rx={outerCap}
      fill="#67e8f9" fillOpacity={feather ? 0.16 : 0.46} stroke="#a5f3fc" strokeWidth={squareEnds ? 2 : 1} vectorEffect="non-scaling-stroke" />
    {feather > 0 && <line x2={distance} stroke="#67e8f9" strokeOpacity={0.16} strokeWidth={radiusM + inner} />}
    {feather > 0 && inner > 0 && <>
      <rect x={squareEnds ? 0 : -innerCap} y={-top} width={distance + 2 * innerCap} height={top + bottom} rx={innerCap}
        fill="#a5f3fc" fillOpacity={0.26} stroke={squareEnds ? 'none' : '#cffafe'} strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />
      {squareEnds && <path d={`M0 ${-top}H${distance} M0 ${bottom}H${distance}`}
        stroke="white" strokeDasharray="3 2" vectorEffect="non-scaling-stroke" />}
    </>}
    <line x2={distance} stroke="#facc15" strokeWidth={2} vectorEffect="non-scaling-stroke" />
  </g>;
  return <g transform={transform} pointerEvents="none">
    <g transform={axis}>
      {/* Clip even the non-scaling outline to the exact start and end planes. */}
      {squareEnds ? <svg x={0} y={-radiusM} width={distance} height={2 * radiusM}
        viewBox={`0 ${-radiusM} ${distance} ${2 * radiusM}`} overflow="hidden">{bands}</svg> : bands}
    </g>
  </g>;
}

export const TerrainHeightMap = memo(function TerrainHeightMap({ definition, straightGrade }: Props) {
  const { widthM, lengthM } = definition;
  const scale = definition.appearance.site?.scale ?? 1;
  const cells = useMemo(() => heightCells(definition), [definition]);
  const clipId = useId();
  const footprint = gradeFootprint(definition.mapEdges, straightGrade, clipId);
  const viewBox = `${-widthM / 2} ${-lengthM / 2} ${widthM} ${lengthM}`;
  return <figure>
    <svg role="img" aria-label={footprint ? 'Top view of Terrain heights with Straight grade footprint' : 'Top view of Terrain heights'}
      viewBox={viewBox} preserveAspectRatio="xMidYMid meet" className="block h-auto max-h-60 w-full">
      {cells}
      {/* Clip at the Terrain edges even when the viewport has side margins. */}
      {footprint && <svg x={-widthM / 2} y={-lengthM / 2} width={widthM} height={lengthM} viewBox={viewBox} overflow="hidden">
        {footprint}
      </svg>}
    </svg>
    <figcaption className="mt-1 text-center tabular-nums text-muted-foreground">
      {formatTerrainMeasurement(widthM * scale)} &times; {formatTerrainMeasurement(lengthM * scale)} m
    </figcaption>
  </figure>;
});
