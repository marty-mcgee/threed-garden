'use client';

import { MoveHorizontal, Pentagon, RectangleHorizontal } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Slider } from '@/components/ui/slider';
import type { TerrainDefinition } from '@/libraries/services/threed/terrains/terrain-core';
import { TerrainHelp } from './TerrainHelp';
import { formatTerrainMeasurement } from './terrain-preview';
import { gradeWidthRanges, maxGradeWidth, wideSlopeDraft, type straightGradeRun, type StraightGradeDraft } from './straight-grade';

interface Props {
  surface: TerrainDefinition;
  run: ReturnType<typeof straightGradeRun>;
  draft: StraightGradeDraft;
  onChange: (draft: StraightGradeDraft) => void;
  squareEnds: boolean;
  followPerimeter: boolean;
  onPerimeterChange: (follow: boolean) => void;
  cornerCount?: number;
  onShape: () => void;
  onSquareEndsChange: (squareEnds: boolean) => void;
  radiusM?: number;
  riseM?: number;
  showArea: boolean;
  disabled: boolean;
  onShowArea: (visible: boolean) => void;
}

export function StraightGradeControls({ surface, run, draft, onChange, squareEnds, cornerCount, onShape, onSquareEndsChange, followPerimeter, onPerimeterChange, radiusM, riseM, showArea, onShowArea, disabled }: Props) {
  const ranges = gradeWidthRanges(surface);
  const [sliderMax, setSliderMax] = useState(ranges.site);
  const widthM = Math.min(maxGradeWidth, Math.max(0, Number(draft.width) || 0));
  // A typed or reopened width can require a wider scale. Never contract
  // the scale under the pointer when dragging back towards zero.
  if (widthM > sliderMax) setSliderMax(widthM <= ranges.site ? ranges.site : maxGradeWidth);
  const preset = wideSlopeDraft(surface);
  const reachesEdge = !cornerCount && run && radiusM !== undefined && radiusM > run.clearanceM + 1e-8;
  const fitWidth = run?.fitWidth ?? 0;
  const blendM = Math.max(0, Number(draft.blend) || 0);
  const coverWidth = run ? Math.min(maxGradeWidth, Number((run.coverWidth + 2 * blendM).toFixed(4))) : 0;

  function resize(width: number) {
    onChange({
      width: String(width),
      blend: String(Math.min(blendM, width / 2)),
    });
  }

  function resizeRectangle(width: number) {
    onSquareEndsChange(true);
    resize(width);
  }

  return <>
    <div className="flex items-center justify-between gap-1">
      <span className="font-semibold">{cornerCount ? `Shape · ${cornerCount} corners` : 'Straight grade'}</span>
      {cornerCount ? <Button type="button" size="xs" variant="outline" onClick={onShape}>
        <Pentagon aria-hidden="true" />Edit shape
      </Button> : <TerrainHelp content={`Use a ${preset.width} m grade and blend over ${preset.blend} m on each side. Keeps both elevations.`}>
        <Button type="button" size="xs" variant="outline" onClick={() => onChange(preset)}>
          <MoveHorizontal aria-hidden="true" className="size-3" />Wide slope
        </Button>
      </TerrainHelp>}
    </div>
    <div role="group" aria-label="End shape" className="grid grid-cols-2 gap-1">
      <TerrainHelp content="The grade stops at the two end bars. Drag the gold handles to position them.">
        <Button type="button" size="xs" variant={squareEnds && !cornerCount ? 'secondary' : 'outline'} aria-pressed={squareEnds && !cornerCount}
          onClick={() => onSquareEndsChange(true)}>
          <RectangleHorizontal aria-hidden="true" className="size-3.5" />Rectangle
        </Button>
      </TerrainHelp>
      <TerrainHelp content="Rounded caps extend half the width beyond each endpoint.">
        <Button type="button" size="xs" variant={!squareEnds ? 'secondary' : 'outline'} aria-pressed={!squareEnds}
          onClick={() => onSquareEndsChange(false)}>
          <span aria-hidden="true" className="h-2.5 w-4 rounded-full border border-current" />Rounded
        </Button>
      </TerrainHelp>
    </div>
    <div className="grid grid-cols-2 gap-2">
      <label>
        <TerrainHelp content={cornerCount
          ? 'Stretch the outline sideways about the gold line. Width is twice the distance to the farthest corner. Both end bars stay fixed.'
          : 'Total distance across the selection, including the blend on both sides. Enter up to 2,000 m.'}>
          <span tabIndex={0} className="cursor-help">Area width (m)</span>
        </TerrainHelp>
        <Input type="number" min="0.02" max={maxGradeWidth} step="any"
          value={cornerCount && /\.\d{5}/.test(draft.width) ? formatTerrainMeasurement(Number(draft.width)) : draft.width}
          onChange={event => onChange({
            ...draft,
            width: event.target.value,
          })} />
      </label>
      <label>
        <TerrainHelp content="Blend into existing heights inside the boundary. Zero uses the sharpest edge the grid supports.">
          <span tabIndex={0} className="cursor-help">Edge blend (m)</span>
        </TerrainHelp>
        <Input type="number" min="0" max="1000" step="any" value={draft.blend} onChange={event => onChange({
          ...draft,
          blend: event.target.value,
        })} />
      </label>
    </div>
    <div className="flex items-center gap-2">
      <Slider className="h-5 w-auto min-w-0 flex-1"
        min={0} max={sliderMax} step={0.1} value={[widthM]} disabled={disabled}
        onValueChange={([width]) => resize(Math.max(0.02, width))}
        trackClassName="w-auto bg-muted"
        rangeClassName="bg-cyan-600 dark:bg-cyan-400"
        thumbProps={{
          'aria-label': 'Adjust area width',
          'aria-valuetext': `${formatTerrainMeasurement(widthM)} metres`,
          className: 'cursor-ew-resize border-2 border-cyan-600 focus-visible:outline focus-visible:outline-2 dark:border-cyan-400',
        }}
      />
      {ranges.options.length > 1 && <TerrainHelp content="Change the slider range without resizing the grade. Reduce the width first to use a smaller range.">
        <select aria-label="Width slider maximum" className="h-6 w-auto rounded border bg-background px-1 text-xs"
          value={sliderMax} onChange={event => setSliderMax(Number(event.target.value))}>
          {ranges.options.map(limit => <option key={limit} value={limit} disabled={limit < widthM}>Max {limit} m</option>)}
        </select>
      </TerrainHelp>}
    </div>
    <div className="flex flex-wrap items-center justify-between gap-1">
      <label className="flex items-center gap-1">
        <input type="checkbox" checked={showArea} onChange={event => onShowArea(event.target.checked)} />
        Show area
      </label>
      {!cornerCount && <TerrainHelp content="Draw or adjust individual corners on the height map.">
        <Button type="button" size="xs" variant="outline" onClick={onShape}>Outline</Button>
      </TerrainHelp>}
    </div>
    {!cornerCount && <div className="grid grid-cols-2 gap-1">
      <TerrainHelp content="Fit a rectangle inside the nearest Terrain edge. Both end bars stay fixed.">
        <Button type="button" size="xs" variant="outline" onClick={() => resizeRectangle(fitWidth)}
          disabled={fitWidth < 0.02}>Fit width</Button>
      </TerrainHelp>
      <TerrainHelp content={run && run.coverWidth > maxGradeWidth
        ? 'Full coverage exceeds 2,000 m. Move the line closer to the center.'
        : 'Extend a rectangle to both sides of the Terrain, allowing for the edge blend. Start and End stay fixed.'}>
        <Button type="button" size="xs" variant="outline" onClick={() => resizeRectangle(coverWidth)}
          disabled={!run || run.coverWidth > maxGradeWidth}>Cover width</Button>
      </TerrainHelp>
    </div>}
    <div>
      <TerrainHelp content="Follow the slope through the Terrain edge, or hold the part of the perimeter touched by this drawing at zero.">
        <span tabIndex={0} className="cursor-help font-medium">Perimeter</span>
      </TerrainHelp>
      <div role="group" aria-label="Perimeter elevation" className="mt-1 grid grid-cols-2 gap-1">
        <Button type="button" size="xs" variant={followPerimeter ? 'secondary' : 'outline'} aria-pressed={followPerimeter}
          onClick={() => onPerimeterChange(true)}>Follow grade</Button>
        <Button type="button" size="xs" variant={followPerimeter ? 'outline' : 'secondary'} aria-pressed={!followPerimeter}
          onClick={() => onPerimeterChange(false)}>Pin to 0 m</Button>
      </div>
    </div>
    {radiusM === undefined
      ? <p role="alert" className="text-destructive">Use a width of 0.02 to 2,000 m. Blend must be between zero and half the width.</p>
      : !run
        ? <p className="text-muted-foreground">Drag from start to end on the Terrain or select a Straight drawing.</p>
        : <>
          <p className="text-muted-foreground tabular-nums">
            Run {formatTerrainMeasurement(run.lengthM)} m
            {riseM !== undefined && <> · Grade {formatTerrainMeasurement(100 * riseM / run.lengthM)}%</>}
          </p>
          {reachesEdge && <p className="text-muted-foreground">
            Only the portion inside the Terrain will be graded.
          </p>}
        </>}
  </>;
}
