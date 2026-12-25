'use client';

import { useEffect, useId, useMemo, useRef, useState, type PointerEvent } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Maximize, RotateCcw, Trash2, Undo2, ZoomOut } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { terrainOutlineError, type TerrainDefinition, type TerrainDrawing } from '@/libraries/services/threed/terrains/terrain-core';
import { heightCells } from '@/components/threed/terrains/TerrainHeightMap';
import { clampCorner, gradeOverlapsSite, gradePlanBounds, gradeShape, planAxis, planCorners, planEndpoints, type GradeDirection, type GradeShape, type PlanPoint } from './straight-grade';
import { formatTerrainMeasurement } from './terrain-preview';

interface Props {
  surface: TerrainDefinition;
  existing?: Omit<GradeShape, 'outline'> & { outline?: TerrainDrawing['outline'] };
  onClose: () => void;
  onUse: (shape: GradeShape) => void;
}

const directions = [
  ['right', ArrowRight, 'Left to right'],
  ['left', ArrowLeft, 'Right to left'],
  ['down', ArrowDown, 'Top to bottom'],
  ['up', ArrowUp, 'Bottom to top'],
] as const;

export function TerrainShapeDialog({ surface, existing, onClose, onUse }: Props) {
  const { widthM, lengthM } = surface;
  const line = existing ? planEndpoints(surface, existing.points) : [];
  const [direction, setDirection] = useState<GradeDirection>(existing ? 'line' : 'right');
  const [corners, setCorners] = useState<PlanPoint[]>(() => existing && existing.radiusM >= 0.01 && existing.radiusM <= 1000
    ? planCorners(line, existing.radiusM, existing.outline)
    : []);
  // Frame the whole saved shape once. Moving a grip must not change its map scale.
  const [bounds, setBounds] = useState(() => gradePlanBounds(surface, [...corners, ...line]));
  const [history, setHistory] = useState<PlanPoint[][]>([]);
  const [selected, setSelected] = useState<number>();
  const drag = useRef<{ index: number; id: number; previous: PlanPoint[] } | null>(null);
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const clip = useId();
  const cells = useMemo(() => heightCells(surface, 320), [surface]);
  const axis = planAxis(corners, direction, line);
  const locked = direction === 'line';
  const shape = gradeShape(surface, corners, axis, locked ? existing?.points : undefined);
  const error = corners.length < 3 ? undefined : !shape
    ? locked ? 'Keep corners between the two end bars or choose another direction.' : 'Check the slope direction and the 1,000 m coordinate and radius limits.'
    : terrainOutlineError(shape.outline) ?? (!gradeOverlapsSite(surface, corners) ? 'Move part of the shape inside the Terrain.' : undefined);
  const [a, b] = axis;
  const run = a && b ? Math.hypot(b.x - a.x, b.z - a.z) : 0;
  const [unit, setUnit] = useState(bounds.width / 800);
  const points = corners.map(p => `${p.x},${p.z}`).join(' ');
  const midpoints = corners.map((p, i) => {
    const next = corners[(i + 1) % corners.length];
    return {
      x: (next.x + p.x) / 2,
      z: (next.z + p.z) / 2,
    };
  });

  // Prefer a label just inside each bar. Shift away from the grips or
  // omit the label at tight zoom levels instead of obscuring a control.
  function labelOffset(p: PlanPoint, i: number) {
    const dx = (i ? -1 : 1) * (b.x - a.x) / run;
    const dz = (i ? -1 : 1) * (b.z - a.z) / run;
    for (const [along, side] of [[35, 0], [35, -26], [35, 26], [65, 0], [-35, 0], [0, 34], [0, -34]]) {
      const x = dx * along - dz * side;
      const z = dz * along + dx * side;
      const cx = p.x + x * unit;
      const cz = p.z + z * unit;
      if (cx - 22 * unit < bounds.x || cx + 22 * unit > bounds.x + bounds.width
        || cz - 11 * unit < bounds.z || cz + 11 * unit > bounds.z + bounds.length) continue;
      if ([...corners, ...midpoints].some(q => Math.abs(cx - q.x) < 34 * unit && Math.abs(cz - q.z) < 23 * unit)) continue;
      if (along > 0 && run / unit < 2 * along + 46) continue;
      return `translate(${x} ${z})`;
    }
  }
  useEffect(() => {
    if (!svg) return;
    const updateScale = () => {
      const scale = Math.min(svg.clientWidth / bounds.width, svg.clientHeight / bounds.length);
      if (scale) setUnit(1 / scale);
    };
    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [svg, bounds]);

  function remember(points: PlanPoint[]) {
    setHistory(current => [...current.slice(-49), points]);
  }

  function replace(next: PlanPoint[], index?: number) {
    remember(corners);
    setCorners(next);
    setSelected(index);
  }

  function constrain(point: PlanPoint) {
    return clampCorner(surface, point, locked ? line : []);
  }

  function locate(event: PointerEvent<SVGSVGElement>) {
    const matrix = event.currentTarget.getScreenCTM()!;
    const rect = event.currentTarget.getBoundingClientRect();
    const p = new DOMPoint(
      Math.max(rect.left + 11, Math.min(rect.right - 11, event.clientX)),
      Math.max(rect.top + 11, Math.min(rect.bottom - 11, event.clientY)),
    ).matrixTransform(matrix.inverse());
    return constrain({ x: p.x, z: p.y });
  }

  function moveCorner(index: number, point: PlanPoint) {
    setCorners(current => current.map((p, i) => i === index ? point : p));
  }

  // Nudges and projection onto a diagonal end bar can move a grip out of view.
  // Include letterboxed space and never reframe in the middle of a drag.
  function revealCorners(next: PlanPoint[]) {
    if (!svg) return;
    const centerX = bounds.x + bounds.width / 2;
    const centerZ = bounds.z + bounds.length / 2;
    if (next.some(p => Math.abs(p.x - centerX) > (svg.clientWidth / 2 - 10) * unit
      || Math.abs(p.z - centerZ) > (svg.clientHeight / 2 - 10) * unit)) {
      setBounds(gradePlanBounds(surface, [...next, ...line]));
    }
  }

  function removeCorner(index: number) {
    replace(corners.filter((_, i) => i !== index));
  }

  function finishDrag(event: PointerEvent<SVGSVGElement>) {
    const active = drag.current;
    if (active?.id !== event.pointerId) return;
    drag.current = null;
    if (event.type === 'pointercancel') setCorners(active.previous);
    else if (active.previous !== corners) {
      remember(active.previous);
      revealCorners(corners);
    }
  }

  const area = Math.abs(corners.reduce((value, p, index) => {
    const next = corners[(index + 1) % corners.length];
    return value + p.x * next.z - next.x * p.z;
  }, 0)) / 2;

  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent className="max-h-[94dvh] gap-3 overflow-y-auto p-4 sm:max-w-5xl">
      <DialogHeader className="pr-6 text-left">
        <DialogTitle>{existing ? 'Edit grade shape' : 'Draw grade shape'}</DialogTitle>
        <DialogDescription>
          Click to place corners. Drag a corner to move it, or use a + between corners to add a bend.
          {' '}You can draw past the white border. Amber areas are outside the Terrain and won’t be graded.
        </DialogDescription>
      </DialogHeader>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div role="group" aria-label="Slope direction" className="flex flex-wrap items-center gap-1">
          <span className="mr-1 font-medium">Slope</span>
          {existing && <Button type="button" size="xs" variant={locked ? 'default' : 'outline'} aria-pressed={locked}
            onClick={() => setDirection('line')}>Keep endpoints</Button>}
          {directions.map(([value, Icon, label]) => <Button key={value} type="button" size="icon-xs"
            aria-label={label} title={label} aria-pressed={direction === value}
            variant={direction === value ? 'default' : 'outline'} onClick={() => setDirection(value)}>
            <Icon className="size-4" />
          </Button>)}
        </div>
        <div role="group" aria-label="Map view" className="flex items-center gap-1">
          <Button type="button" size="xs" variant="outline" disabled={Math.max(bounds.width, bounds.length) >= 4000}
            onClick={() => setBounds(current => ({
              x: current.x - current.width / 4,
              z: current.z - current.length / 4,
              width: current.width * 1.5,
              length: current.length * 1.5,
            }))}><ZoomOut />More room</Button>
          <Button type="button" size="xs" variant="outline" onClick={() => setBounds(gradePlanBounds(surface, [...corners, ...line]))}>
            <Maximize />Fit view
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" size="xs" variant="outline" disabled={!history.length} onClick={() => {
            const previous = history.at(-1)!;
            setCorners(previous);
            revealCorners(previous);
            setHistory(history.slice(0, -1));
            setSelected(undefined);
          }}><Undo2 />Undo</Button>
          <Button type="button" size="xs" variant="outline" disabled={selected === undefined}
            onClick={() => { if (selected !== undefined) removeCorner(selected); }}><Trash2 />Remove corner</Button>
          <Button type="button" size="xs" variant="outline" disabled={!corners.length} onClick={() => replace([])}>
            <RotateCcw />Redraw
          </Button>
        </div>
      </div>
      <svg ref={setSvg} role="group" aria-label="Grade outline map" className="block h-[min(43dvh,78vw)] min-h-48 w-full cursor-crosshair touch-none select-none rounded-md bg-slate-950 sm:h-[min(54dvh,32rem)]"
        viewBox={`${bounds.x} ${bounds.z} ${bounds.width} ${bounds.length}`}
        onPointerDown={event => {
          if (event.button !== 0 || drag.current || corners.length >= 16) return;
          const next = [...corners, locate(event)];
          replace(next, corners.length);
          revealCorners(next);
        }}
        onPointerMove={event => {
          if (drag.current?.id === event.pointerId) moveCorner(drag.current.index, locate(event));
        }}
        onPointerUp={finishDrag} onPointerCancel={finishDrag}>
        <defs>
          <clipPath id={clip}><rect x={-widthM / 2} y={-lengthM / 2} width={widthM} height={lengthM} /></clipPath>
        </defs>
        <g pointerEvents="none">
          {/* The opaque height map covers the amber outline wherever grading applies. */}
          <polygon points={points} fill="#fbbf24" fillOpacity={0.25} stroke="#fbbf24" strokeWidth={2.5 * unit} strokeLinejoin="round" />
          {cells}
          <rect x={-widthM / 2} y={-lengthM / 2} width={widthM} height={lengthM} fill="#020617" opacity={0.24} />
          <polygon points={points} fill={error ? '#fb7185' : '#22d3ee'} fillOpacity={0.28} clipPath={`url(#${clip})`}
            stroke={error ? '#fda4af' : '#67e8f9'} strokeWidth={2.5 * unit} strokeLinejoin="round" />
          <rect x={-widthM / 2} y={-lengthM / 2} width={widthM} height={lengthM} fill="none" stroke="white" strokeWidth={1.5 * unit} />
          {run > 0 && <g stroke="#fde047" strokeWidth={1.8 * unit}>
            <line x1={a.x} y1={a.z} x2={b.x} y2={b.z} strokeDasharray={`${5 * unit} ${3 * unit}`} />
            {axis.map((p, i) => {
              const t = Math.hypot(bounds.width, bounds.length) / run;
              const x = (b.z - a.z) * t;
              const z = (a.x - b.x) * t;
              return <line key={i} x1={p.x - x} y1={p.z - z} x2={p.x + x} y2={p.z + z} strokeDasharray={`${3 * unit} ${4 * unit}`} />;
            })}
          </g>}
        </g>
        {run > 0 && axis.map((p, i) => {
          const transform = labelOffset(p, i);
          return <g key={i} pointerEvents="none" transform={`translate(${p.x} ${p.z}) scale(${unit})`}>
            <circle r={4} fill="#fde047" />
            {transform && <g transform={transform}>
              <rect x={-22} y={-11} width={44} height={22} rx={4} fill="#0f172a" />
              <text textAnchor="middle" y={4} fontSize={12} fontWeight={600} fill="#fef08a">{i ? 'End' : 'Start'}</text>
            </g>}
          </g>;
        })}
        {corners.length >= 3 && corners.length < 16 && corners.map((p, i) => {
          const next = corners[(i + 1) % corners.length];
          if (Math.hypot(next.x - p.x, next.z - p.z) < 42 * unit) return null;
          const { x, z } = midpoints[i];
          const insert = () => replace([...corners.slice(0, i + 1), { x, z }, ...corners.slice(i + 1)], i + 1);
          return <g key={i} role="button" aria-label={`Insert after corner ${i + 1}`} tabIndex={0} className="cursor-pointer"
            transform={`translate(${x} ${z}) scale(${unit})`} onPointerDown={e => e.stopPropagation()} onClick={insert}
            onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); insert(); } }}>
            <circle r={9} stroke="#a5f3fc" fill="#083344" />
            <path d="M-4 0H4M0 -4V4" stroke="white" strokeWidth={1.6} />
          </g>;
        })}
        {corners.map((p, i) => <g key={i} transform={`translate(${p.x} ${p.z}) scale(${unit})`}
          className="cursor-grab active:cursor-grabbing" role="button" aria-label={`Corner ${i + 1}`} tabIndex={0}
          onFocus={() => setSelected(i)}
          onPointerDown={e => {
            e.stopPropagation();
            if (e.button !== 0 || drag.current) return;
            setSelected(i);
            drag.current = {
              index: i,
              id: e.pointerId,
              previous: corners,
            };
            svg?.setPointerCapture(e.pointerId);
          }}
          onKeyDown={e => {
            if (e.key === 'Delete' || e.key === 'Backspace') {
              e.preventDefault();
              removeCorner(i);
            }
            const step = e.shiftKey ? 1 : 0.1;
            const x = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
            const z = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
            if (!x && !z) return;
            e.preventDefault();
            const point = constrain({ x: p.x + x, z: p.z + z });
            const next = corners.map((corner, index) => index === i ? point : corner);
            replace(next, i);
            revealCorners(next);
          }}>
          <circle r={10} fill={selected === i ? '#fef08a' : '#ecfeff'} stroke="#164e63" strokeWidth={2} />
          <text textAnchor="middle" y={4} fontSize={11} fontWeight={700} fill="#083344">{i + 1}</text>
        </g>)}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums text-muted-foreground">
        <span>{corners.length} / 16 corners{shape && !error && <> · Outline {formatTerrainMeasurement(area)} m² · Run {formatTerrainMeasurement(run)} m</>}</span>
        <span>{locked ? 'Gold bars mark the fixed Start and End.' : 'Gold bars follow the outermost corners.'}</span>
      </div>
      <DialogFooter className="flex-row flex-wrap items-center justify-end">
        <span className="mr-auto text-sm" role="status">
          {error ? <span className="text-destructive">{error}</span> : corners.length < 3 ? 'Place at least three corners.' : 'Preview in 3D before applying elevation.'}
        </span>
        <Button type="button" variant="outline" size="sm" onClick={onClose}>Cancel</Button>
        <Button type="button" size="sm" variant="success" disabled={!shape || !!error} onClick={() => { if (shape && !error) onUse(shape); }}>Use shape</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
