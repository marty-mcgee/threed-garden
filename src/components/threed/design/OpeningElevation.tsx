'use client';

import { useEffect, useId, useRef, useState, type PointerEvent } from 'react';
import { CircleMinus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '@/components/ui/context-menu';
import {
  cutoutBounds, INCH, snapPointToGrid, validateDesign, wallFrame, wallHeightAt, wallOpeningFace, wallPlanGeometry,
  type DesignDocument, type DesignOpening, type DesignWall, type PlanPoint,
} from '@/libraries/services/threed/design/document';
import { formatPlanLength } from '@/libraries/services/threed/design/plan-navigation';
import { formatElevationCoordinate, openingGridSpacing, openingSnapOptions } from '@/libraries/services/threed/design/opening-elevation-grid';

interface Props {
  doc: DesignDocument;
  opening: DesignOpening;
  displayed: DesignOpening;
  wall: DesignWall;
  direction: 1 | -1;
  units: 'imperial' | 'metric';
  showGrid: boolean;
  onShowGridChange: (visible: boolean) => void;
  snapMetres: number;
  onSnapMetresChange: (step: number) => void;
  disabled: boolean;
  onPreview: (next: DesignDocument | null) => void;
  onCommit: (next: DesignDocument) => void;
}

interface PointDrag {
  base: DesignDocument;
  lastValid: DesignDocument | null;
  pointerId: number;
  at: number;
  corners: PlanPoint[];
  inserted: boolean;
  screenX: number;
  screenY: number;
  pointerStart: DOMPoint;
}

export function OpeningElevation({
  doc, opening, displayed, wall, direction, units, showGrid, onShowGridChange, snapMetres, onSnapMetresChange, disabled, onPreview, onCommit,
}: Props) {
  const [selected, select] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [fit, setFit] = useState<'wall' | 'opening'>('wall');
  const [size, setSize] = useState({
    width: 800,
    height: 400,
  });
  const svg = useRef<SVGSVGElement>(null);
  const gridId = useId();
  const drag = useRef<PointDrag | null>(null);
  const ring = wallOpeningFace(displayed);
  const selectedPoint = selected === null ? undefined : ring[selected];
  const name = opening.kind === 'door' ? 'Door' : 'Window';
  const length = wallFrame(doc, wall).length;
  const endHeight = wall.endHeight ?? wall.height;
  const height = Math.max(wall.height, endHeight);
  const wallFace = [
    { x: 0, z: 0 },
    { x: length, z: 0 },
    { x: length, z: endHeight },
    { x: 0, z: wall.height },
  ];
  const limits = wallPlanGeometry(doc, wall);
  // Fit committed bounds so previews don't shift the coordinate system under the pointer.
  const fitWall = fit === 'wall';
  const spanX = fitWall ? length : opening.width;
  const spanY = fitWall ? height : opening.height;
  const centerX = fitWall ? length / 2 : opening.offset + opening.width / 2;
  const centerY = fitWall ? height / 2 : opening.sill + opening.height / 2;
  const scale = Math.min((size.width - 48) / spanX, (size.height - 64) / spanY);
  const horizontalScale = direction * scale;
  const screenX = (x: number) => size.width / 2 + (x - centerX) * horizontalScale;
  const screenY = (z: number) => size.height / 2 - (z - centerY) * scale;
  const polygon = (corners: PlanPoint[]) => corners.map(p => `${screenX(p.x)},${screenY(p.z)}`).join(' ');
  const grid = openingGridSpacing(units, snapMetres, scale);
  const gridPixels = grid.metres * scale;
  const majorPixels = gridPixels * 5;
  const wallPoints = polygon(wallFace);
  const selectedPoints = polygon(ring);
  // Keep the labels inside long Walls; let them extend outwards on short Walls.
  const startLabelFacesRight = (direction === 1) === (length * scale >= 90);

  useEffect(() => {
    const viewport = svg.current;
    if (!viewport) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width > 48 && height > 64) setSize({ width, height });
    });
    observer.observe(viewport);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => {
    if (drag.current) {
      drag.current = null;
      svg.current?.removeAttribute('data-dragging');
      onPreview(null);
    }
  }, [doc, disabled, onPreview]);

  function reshape(corners: PlanPoint[]) {
    const bounds = cutoutBounds(corners.map(p => ({ along: p.x, across: p.z })));
    return validateDesign({
      ...doc,
      version: doc.version >= 16 ? doc.version : 16,
      stairs: doc.stairs ?? [],
      openings: doc.openings.map(item => item.id === opening.id ? {
        ...item,
        offset: bounds.along,
        sill: bounds.across,
        width: bounds.width,
        height: bounds.length,
        outline: bounds.outline,
      } : item),
    });
  }

  function removePoint(index: number) {
    if (disabled || drag.current || ring.length <= 3 || !ring[index]) return;
    try {
      onCommit(reshape(ring.filter((_, i) => i !== index)));
      select(null);
      setError('');
    } catch (cause) { setError((cause as Error).message); }
  }

  function insertedRing(index: number) {
    const corners = wallOpeningFace(opening);
    const a = corners[index], b = corners[(index + 1) % corners.length];
    corners.splice(index + 1, 0, { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    return corners;
  }

  function svgPoint(event: PointerEvent<SVGSVGElement>) {
    const transform = event.currentTarget.getScreenCTM()!;
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(transform.inverse());
  }

  function onDown(event: PointerEvent<SVGSVGElement>) {
    const target = (event.target as Element).closest('[data-opening-corner], [data-opening-insert]');
    if (disabled || !target || event.button !== 0 || drag.current) return;
    const inserted = target.hasAttribute('data-opening-insert');
    const index = Number(target.getAttribute(inserted ? 'data-opening-insert' : 'data-opening-corner'));
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    if (event.shiftKey && !inserted) { removePoint(index); return; }
    const corners = inserted ? insertedRing(index) : wallOpeningFace(opening);
    try {
      const lastValid = inserted ? reshape(corners) : null;
      if (lastValid) onPreview(lastValid);
      const at = inserted ? index + 1 : index;
      select(at);
      setError('');
      drag.current = {
        base: doc,
        lastValid,
        pointerId: event.pointerId,
        at,
        corners,
        inserted,
        screenX: event.clientX,
        screenY: event.clientY,
        pointerStart: svgPoint(event),
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      event.currentTarget.dataset.dragging = 'true';
    } catch (cause) { setError((cause as Error).message); }
  }

  function sample(event: PointerEvent<SVGSVGElement>, finish: boolean) {
    const edit = drag.current;
    if (!edit || edit.pointerId !== event.pointerId || disabled || edit.base !== doc) return;
    try {
      const corners = [...edit.corners];
      const moved = Math.hypot(event.clientX - edit.screenX, event.clientY - edit.screenY) >= 3;
      if (moved) {
        const p = svgPoint(event);
        const start = corners[edit.at];
        const point = snapPointToGrid({
          x: start.x + (p.x - edit.pointerStart.x) / horizontalScale,
          z: start.z - (p.y - edit.pointerStart.y) / scale,
        }, snapMetres);
        const x = Math.max(limits.startClearance, Math.min(length - limits.endClearance, point.x));
        const minHeight = opening.kind === 'door' ? 0 : INCH;
        corners[edit.at] = {
          x,
          z: Math.max(minHeight, Math.min(wallHeightAt(wall, x, length) - INCH, point.z)),
        };
      }
      const updated = corners[edit.at], original = edit.corners[edit.at];
      if (edit.inserted || Math.hypot(updated.x - original.x, updated.z - original.z) > 1e-8) {
        edit.lastValid = reshape(corners);
      } else {
        edit.lastValid = null;
      }
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      if (finish && edit.lastValid) onCommit(edit.lastValid);
      else onPreview(edit.lastValid);
      if (finish) {
        drag.current = null;
        delete event.currentTarget.dataset.dragging;
        if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  }

  function cancelDrag() {
    const edit = drag.current;
    if (!edit) return;
    drag.current = null;
    const viewport = svg.current;
    if (viewport) {
      delete viewport.dataset.dragging;
      if (viewport.hasPointerCapture(edit.pointerId)) viewport.releasePointerCapture(edit.pointerId);
    }
    onPreview(null);
    if (edit.inserted) select(null);
    setError('');
  }

  return <section data-testid="opening-elevation" aria-label={name + ' elevation'} className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 className="text-sm font-semibold">{wall.name || 'Host Wall'}</h3>
        <p className="text-xs text-muted-foreground">Length {formatPlanLength(length, units)} · Start height {formatPlanLength(wall.height, units)} · End height {formatPlanLength(endHeight, units)}</p>
      </div>
      <div role="group" aria-label="Elevation view" className="flex gap-1">
        <Button type="button" size="sm" variant={fitWall ? 'secondary' : 'outline'} aria-pressed={fitWall} onClick={() => { cancelDrag(); setFit('wall'); }}>Fit Wall</Button>
        <Button type="button" size="sm" variant={fitWall ? 'outline' : 'secondary'} aria-pressed={!fitWall} onClick={() => { cancelDrag(); setFit('opening'); }}>Fit Opening</Button>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
      <label className="inline-flex items-center gap-2">
        <input type="checkbox" checked={showGrid} onChange={event => onShowGridChange(event.target.checked)} />
        Show grid
      </label>
      {!disabled && <label className="inline-flex items-center gap-2">
        Snap to
        <select className="h-8 rounded border border-input bg-background px-2 text-foreground"
          value={snapMetres} onChange={event => {
            cancelDrag();
            onSnapMetresChange(Number(event.target.value));
          }}>
          {openingSnapOptions(units).map(option => <option key={option.metres} value={option.metres}>{option.label}</option>)}
        </select>
      </label>}
      {showGrid && <span className="tabular-nums text-muted-foreground">Grid lines every {grid.label}</span>}
    </div>
    <svg ref={svg} aria-label={name + ' outline on Wall face'} viewBox={`0 0 ${size.width} ${size.height}`} tabIndex={0}
      className="block h-[clamp(11rem,50dvh,32rem)] w-full touch-none rounded-lg bg-slate-950"
      onPointerDown={onDown} onPointerMove={event => sample(event, false)} onPointerUp={event => sample(event, true)}
      onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}
      onKeyDown={event => {
        if (event.key === 'Escape' && drag.current) {
          event.stopPropagation(); event.preventDefault(); cancelDrag();
        } else if (event.key === 'Delete' || event.key === 'Backspace') {
          event.stopPropagation(); event.preventDefault();
          if (selected !== null) removePoint(selected);
        }
      }}>
      <polygon data-wall-face={wall.id} points={wallPoints} fill="#334155" stroke="#cbd5e1" strokeWidth="1.5">
        <title>{wall.name || 'Host Wall'}</title>
      </polygon>
      {fitWall && <g fill="#cbd5e1" fontSize="12" pointerEvents="none">
        <text x={screenX(0)} y={screenY(0) + 20} textAnchor={startLabelFacesRight ? 'start' : 'end'}>Start (0)</text>
        <text x={screenX(length)} y={screenY(0) + 20} textAnchor={startLabelFacesRight ? 'end' : 'start'}>End</text>
      </g>}
      {doc.openings.filter(item => item.wallId === wall.id && item.id !== opening.id).map(item =>
        <polygon key={item.id} data-wall-opening={item.id} points={polygon(wallOpeningFace(item))} fill="#0f172a" stroke="#94a3b8">
          <title>{item.name || (item.kind === 'door' ? 'Door' : item.kind === 'window' ? 'Window' : 'Wall Cutout')}</title>
        </polygon>)}
      <polygon points={selectedPoints} fill="#155e75" />
      {showGrid && <g aria-hidden="true" pointerEvents="none">
        <defs>
          <pattern id={gridId} data-elevation-grid-pattern="" data-spacing-metres={grid.metres}
            patternUnits="userSpaceOnUse" x={screenX(0)} y={screenY(0)} width={gridPixels} height={gridPixels}
            viewBox={`0 0 ${gridPixels} ${gridPixels}`}>
            <path d={`M${gridPixels} 0H0V${gridPixels}`} fill="none" stroke="#bae6fd" strokeOpacity=".42" strokeWidth="1.4" />
          </pattern>
          <pattern id={gridId + '-major'} patternUnits="userSpaceOnUse" x={screenX(0)} y={screenY(0)}
            width={majorPixels} height={majorPixels} viewBox={`0 0 ${majorPixels} ${majorPixels}`}>
            <path d={`M${majorPixels} 0H0V${majorPixels}`} fill="none" stroke="#e0f2fe" strokeOpacity=".5" strokeWidth="1.8" />
          </pattern>
        </defs>
        <polygon data-elevation-grid="" points={wallPoints} fill={`url(#${gridId})`} />
        <polygon points={wallPoints} fill={`url(#${gridId}-major)`} />
      </g>}
      <polygon data-selected-opening={opening.id} points={selectedPoints} fill="none" stroke="#67e8f9" strokeWidth="2" />
      {!disabled && ring.length < 64 && ring.map((a, i) => {
        const b = ring[(i + 1) % ring.length];
        return <g key={i} data-opening-insert={i} aria-label={`Add point after corner ${i + 1}`} role="button" tabIndex={0}
          transform={`translate(${screenX((a.x + b.x) / 2)} ${screenY((a.z + b.z) / 2)})`} className="cursor-crosshair"
          onKeyDown={event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault(); event.stopPropagation();
            try { onCommit(reshape(insertedRing(i))); select(i + 1); setError(''); }
            catch (cause) { setError((cause as Error).message); }
          }}>
          <title>Add a point</title>
          <circle r="8" fill="#172033" stroke="#67e8f9" />
          <path d="M-4 0h8 M0 -4v8" stroke="#67e8f9" />
        </g>;
      })}
      {!disabled && ring.map((p, i) =>
        <ContextMenu key={i}><ContextMenuTrigger asChild>
          <circle data-opening-corner={i} cx={screenX(p.x)} cy={screenY(p.z)} r={selected === i ? 6 : 5}
            fill={selected === i ? '#f472b6' : '#facc15'} stroke="#101827" role="button" tabIndex={0}
            aria-label={`Corner ${i + 1}`} onFocus={() => select(i)} onContextMenuCapture={() => select(i)} className="cursor-move">
            <title>Drag to move. Shift-click to remove.</title>
          </circle>
        </ContextMenuTrigger><ContextMenuContent className="z-[5000]">
          <ContextMenuItem disabled={ring.length <= 3} onSelect={() => removePoint(i)}><CircleMinus aria-hidden="true" />Remove Point</ContextMenuItem>
        </ContextMenuContent></ContextMenu>)}
    </svg>
    {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    {!disabled && <div className="flex flex-wrap items-center justify-between gap-2">
      {selectedPoint && selected !== null
        ? <p data-opening-coordinates="" className="flex flex-wrap gap-x-3 gap-y-1 text-xs tabular-nums">
          <span className="font-semibold">Point {selected + 1}</span>
          <span>From Wall start {formatElevationCoordinate(selectedPoint.x, units)}</span>
          <span>Above Wall base {formatElevationCoordinate(selectedPoint.z, units)}</span>
        </p>
        : <p className="text-xs text-muted-foreground">Drag a corner to reshape the {name}. Use an edge + to add a point.</p>}
      <Button type="button" size="sm" variant="outline" disabled={!selectedPoint || ring.length <= 3} onClick={() => selected !== null && removePoint(selected)}>
        <CircleMinus aria-hidden="true" />Remove Point
      </Button>
    </div>}
  </section>;
}
