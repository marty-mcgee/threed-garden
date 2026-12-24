'use client';

import { TerrainMaterial } from '@/components/threed/terrains/TerrainMaterial';
import { TerrainDisplay } from '@/components/threed/terrains/TerrainDisplay';

import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { Html, OrbitControls } from '@react-three/drei';
import { Grid, Line } from '@react-three/drei/legacy';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Eye, Grid2X2, Mountain, Pentagon, Pickaxe, PenLine, Redo2, Ruler, Save, Undo2 } from 'lucide-react';
import * as THREE from 'three';
import type { ComponentRef } from 'react';
import { SafeCanvas } from '@/components/threed/shared/SafeCanvas';
import { Button } from '@/components/ui/button';
import { buildTerrainGeometry } from '@/components/map/presentation/ProjectTerrainGround';
import { StraightGradeOverlay } from './StraightGradeOverlay';
import { planCorners, planEndpoints } from './straight-grade';
import type { TerrainPreview } from './terrain-preview';
import { terrainHeightAt, type TerrainDefinition, type TerrainDrawing, type TerrainPreviewCamera } from '@/libraries/services/threed/terrains/terrain-core';

export function updateTerrainPreviewClipping(camera: THREE.PerspectiveCamera | THREE.OrthographicCamera, radius: number) {
  const far = Math.max(1000, Math.ceil((camera.position.length() + radius * 2) / 100) * 100);
  if (camera.far !== far) {
    camera.far = far;
    camera.updateProjectionMatrix();
  }
}

function TerrainPreviewClipping({ radius }: { radius: number }) {
  const camera = useThree(state => state.camera);
  useFrame(() => updateTerrainPreviewClipping(camera, radius));
  return null;
}

function TerrainCameraControls({ restoredCamera, onCameraChange, enabled, extent, verticalExtent, peak }: {
  restoredCamera?: TerrainPreviewCamera;
  onCameraChange?: (view: TerrainPreviewCamera) => void;
  enabled: boolean;
  extent: number;
  verticalExtent: number;
  peak: number;
}) {
  const camera = useThree(state => state.camera);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const tracking = useRef(false);
  useEffect(() => {
    tracking.current = false;
    if (!restoredCamera || !controls.current || !(camera instanceof THREE.PerspectiveCamera)) return;
    camera.position.fromArray(restoredCamera.position);
    camera.zoom = restoredCamera.zoom;
    camera.fov = restoredCamera.fov;
    camera.updateProjectionMatrix();
    controls.current.target.fromArray(restoredCamera.target);
    controls.current.update();
  }, [camera, restoredCamera]);
  return <OrbitControls ref={controls} makeDefault enabled={enabled}
    minDistance={Math.max(1, extent * 0.15)} maxDistance={Math.max(extent * 4, verticalExtent * 4)}
    target={restoredCamera?.target ?? [0, peak * 0.2, 0]}
    onStart={() => { tracking.current = true; }}
    onChange={() => {
      if (!tracking.current || !controls.current || !(camera instanceof THREE.PerspectiveCamera)) return;
      onCameraChange?.({
        position: camera.position.toArray(),
        target: controls.current.target.toArray(),
        zoom: camera.zoom,
        fov: camera.fov,
      });
    }} />;
}

interface Props {
  restoredCamera?: TerrainPreviewCamera;
  onCameraChange?: (view: TerrainPreviewCamera) => void;
  definition: TerrainDefinition;
  preview: TerrainPreview;
  fillArea?: boolean;
  shapeActive: boolean;
  onShape: () => void;
  straightGrade?: {
    radiusM: number;
    feather: number;
    squareEnds: boolean;
    outline?: TerrainDrawing['outline'];
    perimeterSides?: boolean[];
  };
  brushMode: 'inspect' | 'raise' | 'lower' | 'straight' | 'freeform';
  onBrushModeChange: (mode: Props['brushMode']) => void;
  onSculpt: (xM: number, zM: number) => void;
  drawnPath: { xM: number; zM: number; yM: number }[];
  onDrawnPathChange: Dispatch<SetStateAction<Props['drawnPath']>>;
  selectedDrawingId: string | null;
  onDrawingStart: () => void;
  onSelectDrawing: (id: string) => void;
  onMoveDrawingPoint: (id: string, index: number, xM: number, zM: number) => void;
  onUndo: () => void;
  undoDisabled: boolean;
  onRedo: () => void;
  redoDisabled: boolean;
  onSave: () => void;
  saveDisabled: boolean;
  disabled?: boolean;
}

// Clip in the perimeter's axes, then sample the visible portions in the
// drawing's original frame. A path can leave the site and re-enter elsewhere.
function terrainLineParts(preview: TerrainPreview, source: TerrainDrawing['points'], closed = false) {
  const { definition, placement } = preview;
  const { widthM, lengthM, mapEdges, columns, rows } = definition;
  const stepM = Math.min((mapEdges?.width ?? widthM) / (columns - 1), (mapEdges?.length ?? lengthM) / (rows - 1));
  const points = closed && source.length > 2 ? [...source, source[0]] : source;
  const plan = planEndpoints(definition, points);
  const parts: [number, number, number][][] = [];
  let part: [number, number, number][] | undefined;
  for (let i = 1; i < points.length; i++) {
    let enter = 0;
    let exit = 1;
    function clipAxis(start: number, end: number, half: number) {
      if (Math.max(Math.abs(start), Math.abs(end)) <= half + 1e-8) return true;
      const delta = end - start;
      if (Math.abs(delta) < 1e-12) return false;
      const a = (-half - start) / delta;
      const b = (half - start) / delta;
      enter = Math.max(enter, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      return exit > enter;
    }
    if (!clipAxis(plan[i - 1].x, plan[i].x, widthM / 2) || !clipAxis(plan[i - 1].z, plan[i].z, lengthM / 2)) {
      part = undefined;
      continue;
    }

    const start = points[i - 1];
    const dx = points[i].xM - start.xM;
    const dz = points[i].zM - start.zM;
    const distance = Math.hypot(dx, dz) * (exit - enter);
    if (distance < 1e-10) continue;
    if (!part || enter > 0) {
      part = [];
      parts.push(part);
    }
    const steps = Math.min(64, Math.ceil(distance / stepM));
    for (let step = part.length ? 1 : 0; step <= steps; step++) {
      const t = enter + (exit - enter) * (step / steps);
      const x = t === 1 ? points[i].xM : start.xM + dx * t;
      const z = t === 1 ? points[i].zM : start.zM + dz * t;
      // Roundoff at a plain grid's last sample can otherwise miss its height.
      const xM = mapEdges ? x : Math.max(-widthM / 2, Math.min(widthM / 2, x));
      const zM = mapEdges ? z : Math.max(-lengthM / 2, Math.min(lengthM / 2, z));
      const height = terrainHeightAt(definition, placement, xM, zM);
      part.push([xM, (height ?? 0) + 0.15, zM]);
    }
    if (exit < 1) part = undefined;
  }
  return parts;
}

// Straight endpoints use the drawing's saved coordinate limits. Only the
// overlap with the actual surface is displayed and graded.
function drawingPoint(hit: THREE.Vector3, straight: boolean) {
  return {
    xM: straight ? THREE.MathUtils.clamp(hit.x, -1000, 1000) : hit.x,
    zM: straight ? THREE.MathUtils.clamp(hit.z, -1000, 1000) : hit.z,
    yM: hit.y,
  };
}

function TerrainSurface({ definition, preview, shapeActive, fillArea, straightGrade, brushMode, onBrushModeChange, onSculpt, drawnPath, onDrawnPathChange, selectedDrawingId, onDrawingStart, onSelectDrawing, onMoveDrawingPoint, disabled }: Omit<Props, 'onShape' | 'onUndo' | 'undoDisabled' | 'onRedo' | 'redoDisabled' | 'onSave' | 'saveDisabled'>) {
  const drawing = useRef<number | null>(null);
  const moving = useRef<{
    id: string | null;
    index: number;
    pointerId: number;
    offsetX: number;
    offsetZ: number;
    xM: number;
    zM: number;
  } | null>(null);
  const groundPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), []);
  const geometry = useMemo(() => buildTerrainGeometry(preview, 1), [preview]);
  const { centerXM, centerZM, rotationYDeg, scale } = preview.placement;
  const angle = rotationYDeg * Math.PI / 180;
  useEffect(() => () => geometry.mesh.dispose(), [geometry]);
  const paint = (event: ThreeEvent<PointerEvent>) => {
    if (disabled || moving.current || shapeActive || brushMode === 'inspect' || event.button !== 0) return;
    event.stopPropagation();
    if (brushMode === 'raise' || brushMode === 'lower') {
      onSculpt(event.point.x, event.point.z);
      return;
    }
    drawing.current = event.pointerId;
    groundPlane.constant = -event.point.y;
    onDrawingStart();
    (event.target as Element | null)?.setPointerCapture?.(event.pointerId);
    onDrawnPathChange([drawingPoint(event.point, brushMode === 'straight')]);
  };
  const continueDrawing = (event: ThreeEvent<PointerEvent>) => {
    if (drawing.current !== event.pointerId || disabled || (brushMode !== 'straight' && brushMode !== 'freeform')) return;
    event.stopPropagation();
    // R3F replays the original hit outside the mesh. Continue a Straight
    // drag on the last hit's horizontal plane without adding pickable ground.
    const onSurface = event.ray.distanceSqToPoint(event.point) <= 1e-8;
    if (!onSurface && brushMode !== 'straight') return;
    const hit = onSurface ? event.point : event.ray.intersectPlane(groundPlane, new THREE.Vector3());
    if (!hit) return;
    if (onSurface) groundPlane.constant = -hit.y;
    const point = drawingPoint(hit, brushMode === 'straight');
    onDrawnPathChange(current => {
      if (current.length === 0) return [point];
      const last = current.at(-1)!;
      if (brushMode === 'straight') return [current[0], point];
      if (Math.hypot(last.xM - point.xM, last.zM - point.zM) < 0.15) return current;
      return current.length < 256 ? [...current, point] : current;
    });
  };
  const stopDrawing = (event: ThreeEvent<PointerEvent>) => {
    if (drawing.current !== event.pointerId) return;
    continueDrawing(event);
    drawing.current = null;
    (event.target as Element | null)?.releasePointerCapture?.(event.pointerId);
  };
  const movePoint = (event: ThreeEvent<PointerEvent>) => {
    if (moving.current?.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const intersection = event.ray.intersectPlane(groundPlane, new THREE.Vector3());
    if (!intersection) return;
    intersection.x += moving.current.offsetX;
    intersection.z += moving.current.offsetZ;
    if (handleMode !== 'straight') {
      // Freeform handles stay inside the rotated site.
      const dx = intersection.x - centerXM;
      const dz = intersection.z - centerZM;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const halfWidth = preview.definition.widthM * scale / 2;
      const halfLength = preview.definition.lengthM * scale / 2;
      const x = THREE.MathUtils.clamp(dx * cos - dz * sin, -halfWidth, halfWidth);
      const z = THREE.MathUtils.clamp(dx * sin + dz * cos, -halfLength, halfLength);
      intersection.x = centerXM + x * cos + z * sin;
      intersection.z = centerZM - x * sin + z * cos;
    }
    const { xM, zM, yM } = drawingPoint(intersection, handleMode === 'straight');
    if (Math.hypot(xM - moving.current.xM, zM - moving.current.zM) < 1e-8) return;
    const handle = moving.current.index;
    moving.current = {
      ...moving.current,
      xM,
      zM,
    };
    onDrawnPathChange(current => current.map((point, index) => index === handle ? {
      xM,
      zM,
      yM: handleMode === 'straight' ? yM : point.yM,
    } : point));
  };
  const finishPoint = (event: ThreeEvent<PointerEvent>) => {
    if (moving.current?.pointerId !== event.pointerId) return;
    event.stopPropagation();
    movePoint(event);
    const point = moving.current;
    moving.current = null;
    (event.target as Element | null)?.releasePointerCapture?.(event.pointerId);
    // A new line remains a local draft until Apply elevation.
    if (point.id !== null) onMoveDrawingPoint(point.id, point.index, point.xM, point.zM);
  };
  const handleRadius = Math.max(0.16, Math.min(0.65, Math.max(preview.definition.widthM, preview.definition.lengthM) * 0.008));
  const selectedPath = definition.appearance.authoring?.operations.find(operation =>
    operation.type === 'path' && !operation.drawing.hidden && operation.drawing.id === selectedDrawingId);
  const handleMode = selectedPath?.type === 'path' ? selectedPath.drawing.mode
    : selectedDrawingId === null && brushMode === 'straight' && drawnPath.length === 2 ? 'straight' : null;
  const handles = handleMode ? drawnPath.map(point => {
    const height = terrainHeightAt(preview.definition, preview.placement, point.xM, point.zM);
    // Keep the selected Straight grips on the drag plane beyond the rim.
    if (height === null) return handleMode === 'straight' && brushMode === 'straight' ? point : null;
    return {
      ...point,
      yM: height + 0.15,
    };
  }) : [];
  const straightHandles = useRef<(THREE.Mesh | null)[]>([]);
  // Keep both grips usable when the full imported site is in view.
  useFrame(({ camera, viewport, size }) => {
    if (handleMode !== 'straight' || size.width <= 0) return;
    for (const handle of straightHandles.current) {
      if (!handle) continue;
      const view = viewport.getCurrentViewport(camera, handle.position);
      handle.scale.setScalar(6 * view.width / size.width);
    }
  });
  const { style, elevationColors } = definition.appearance;
  const flatWater = style?.flatWater && style.display === 'color' && elevationColors && elevationColors.waterEnabled !== false;
  const pathParts = drawnPath.length > 1 && (!shapeActive || straightGrade) ? terrainLineParts(preview, drawnPath, fillArea) : [];
  const dash = Math.max(preview.definition.widthM, preview.definition.lengthM) * 0.01;
  return <>
    <group position={[centerXM, 0, centerZM]} rotation={[0, angle, 0]} scale={scale}>
      <TerrainDisplay definition={preview.definition} />
    </group>
    <mesh castShadow receiveShadow geometry={geometry.mesh} onPointerDown={paint} onPointerMove={continueDrawing} onPointerUp={stopDrawing} onPointerCancel={stopDrawing}>
      <TerrainMaterial appearance={definition.appearance} roughness={0.9} />
    </mesh>
    {brushMode === 'straight' && drawnPath.length === 2 && straightGrade && <StraightGradeOverlay
      geometry={geometry.mesh}
      start={drawnPath[0]}
      end={drawnPath[1]}
      radiusM={straightGrade.radiusM}
      feather={straightGrade.feather}
      squareEnds={straightGrade.squareEnds}
      outline={straightGrade.outline}
      perimeterSides={straightGrade.perimeterSides}
      depthTest={style?.surface !== 'blocks' && !flatWater}
    />}
    {!shapeActive && pathParts.map((part, index) =>
      <Line key={index} points={part} color="#facc15" lineWidth={3} raycast={() => null} />)}
    {straightGrade && handles.map((point, index) => {
      if (!point) return null;
      // Only the portion on the Terrain is solid. When the whole axis
      // misses the site, one dashed segment joins the two editable grips.
      const edge = index === 0 ? pathParts[0]?.[0] : pathParts[0]?.at(-1);
      const other = handles[1];
      const target = edge ?? (index === 0 && other ? [other.xM, other.yM, other.zM] as const : null);
      if (!target || Math.hypot(point.xM - target[0], point.zM - target[2]) < 1e-6) return null;
      return <Line key={`guide-${index}`} points={[[point.xM, point.yM, point.zM], [...target]]}
        dashed dashSize={dash} gapSize={dash * 0.7} color="#facc15" lineWidth={1.5} raycast={() => null} />;
    })}
    {definition.appearance.authoring?.operations.map(operation => {
      if (operation.type !== 'path' || operation.drawing.hidden || operation.drawing.id === selectedDrawingId || operation.drawing.points.length < 2) return null;
      const { outline, points, radiusM, fillArea } = operation.drawing;
      const boundary = outline
        ? planCorners(points.map(p => ({ x: p.xM, z: p.zM })), radiusM, outline).map(p => ({ xM: p.x, zM: p.z }))
        : points;
      return terrainLineParts(preview, boundary, !!outline || fillArea).map((part, index) =>
        <Line key={operation.drawing.id + '-' + index} points={part} color="#38bdf8" lineWidth={3} onPointerDown={event => {
          event.stopPropagation();
          if (!disabled) onSelectDrawing(operation.drawing.id);
        }} />);
    })}
    {handleMode && handles.map((point, index) => point && <mesh
      key={`${handleMode}-${selectedDrawingId ?? 'draft'}-${index}`}
      ref={handleMode === 'straight' ? mesh => { straightHandles.current[index] = mesh; } : undefined}
      userData={handleMode === 'straight' ? { interactivePriority: 1 } : undefined}
      position={[point.xM, point.yM + (handleMode === 'straight' ? 0 : handleRadius), point.zM]}
      onPointerDown={event => {
        if (disabled || drawing.current !== null || moving.current || event.button !== 0) return;
        event.stopPropagation();
        // Resume the selected tool without reloading its saved settings over the draft.
        if (brushMode !== handleMode) onBrushModeChange(handleMode);
        groundPlane.constant = -event.eventObject.position.y;
        const grip = event.ray.intersectPlane(groundPlane, new THREE.Vector3());
        if (!grip) return;
        moving.current = {
          id: selectedDrawingId,
          index,
          pointerId: event.pointerId,
          offsetX: point.xM - grip.x,
          offsetZ: point.zM - grip.z,
          xM: point.xM,
          zM: point.zM,
        };
        (event.target as Element | null)?.setPointerCapture?.(event.pointerId);
      }}
      onPointerMove={movePoint}
      onPointerUp={finishPoint}
      onPointerCancel={finishPoint}
    >
      <sphereGeometry args={[handleMode === 'straight' ? 1 : handleRadius, 16, 12]} />
      <meshBasicMaterial color="#facc15" depthTest={false} />
      {handleMode === 'straight' && straightGrade && <Html center style={{ pointerEvents: 'none' }} zIndexRange={[3, 1]}>
        <span className="block whitespace-nowrap rounded border border-yellow-300/70 bg-slate-950/90 px-1.5 py-0.5 text-xs font-medium text-yellow-200"
          style={{ transform: index === 0 ? 'translateY(-22px)' : 'translateY(22px)' }}>
          {index === 0 ? 'Start' : 'End'}
        </span>
      </Html>}
    </mesh>)}
  </>;
}

export function TerrainCanvas({ onShape, shapeActive, restoredCamera, onCameraChange, definition, preview, fillArea, straightGrade, brushMode, onBrushModeChange, onSculpt, drawnPath, onDrawnPathChange, selectedDrawingId, onDrawingStart, onSelectDrawing, onMoveDrawingPoint, onUndo, undoDisabled, onRedo, redoDisabled, onSave, saveDisabled, disabled }: Props) {
  const [showGrid, setShowGrid] = useState(false);
  const site = definition.appearance.site;
  const perimeter = site?.perimeter;
  const extent = Math.max(definition.widthM, definition.lengthM, site && perimeter
    ? (Math.max(perimeter.widthM, perimeter.lengthM) + 2 * Math.hypot(perimeter.centerXM - site.centerXM, perimeter.centerZM - site.centerZM)) / site.scale : 0);
  const { minimum: lowest, maximum: peak } = preview;
  const verticalExtent = Math.max(Math.abs(lowest), peak);
  const gridY = lowest - 0.1;
  return <div className="relative h-full min-h-0 w-full overflow-hidden rounded-lg border bg-[#08182a]" aria-label="3D Terrain editor">
    <SafeCanvas gl={{ shadows: true }} camera={{ position: [extent * 0.75, Math.max(extent * 0.55, peak * 2 + 8), extent * 0.75], fov: 48, near: 0.1, far: Math.max(1000, extent * 8, verticalExtent * 8) }}>
      <TerrainPreviewClipping radius={Math.hypot(extent * 0.75, extent * 0.75, verticalExtent + 0.1)} />
      <color attach="background" args={[definition.appearance.style?.background ?? '#08182a']} />
      {definition.appearance.style?.lighting === 'warm' ? <>
        <hemisphereLight args={['white', 'darkslategrey', 0.4]} />
        <directionalLight castShadow color="orange" position={[-extent * 0.6, extent * 0.8, -extent * 0.6]} intensity={2.5} shadow-mapSize={[2048, 2048]} shadow-camera-left={-extent} shadow-camera-right={extent} shadow-camera-top={extent} shadow-camera-bottom={-extent} shadow-camera-far={extent * 5} shadow-bias={-0.0002} />
        <directionalLight position={[extent, extent, extent]} intensity={0.3} />
      </> : <><ambientLight intensity={1.5} /><directionalLight position={[extent * 0.4, extent, extent * 0.3]} intensity={2} /></>}
      {showGrid && <Grid position={[0, gridY, 0]} args={[extent * 1.5, extent * 1.5]} sectionColor="#2b859f" cellColor="#315263" fadeDistance={extent * 3} />}
      <TerrainSurface shapeActive={shapeActive} preview={preview} fillArea={fillArea} straightGrade={straightGrade} definition={definition} brushMode={brushMode} onBrushModeChange={onBrushModeChange} onSculpt={onSculpt} drawnPath={drawnPath} onDrawnPathChange={onDrawnPathChange} selectedDrawingId={selectedDrawingId} onDrawingStart={onDrawingStart} onSelectDrawing={onSelectDrawing} onMoveDrawingPoint={onMoveDrawingPoint} disabled={disabled} />
      <TerrainCameraControls restoredCamera={restoredCamera} onCameraChange={onCameraChange} enabled={brushMode === 'inspect' && !disabled} extent={extent} verticalExtent={verticalExtent} peak={peak} />
    </SafeCanvas>
    <div role="toolbar" aria-label="Terrain canvas tools" className="absolute right-2 top-2 z-10 flex max-w-[calc(100%-1rem)] flex-wrap items-center justify-end gap-1 rounded-md border border-white/15 bg-slate-900/85 p-1 text-slate-100 shadow-md backdrop-blur-md" onPointerDown={event => event.stopPropagation()} onWheel={event => event.stopPropagation()}>
      <Button type="button" size="sm" variant={brushMode === 'inspect' ? 'secondary' : 'ghost'} className={brushMode === 'inspect' ? 'bg-slate-800/80 text-slate-100 hover:bg-slate-700/80 hover:text-slate-100' : 'text-slate-100 hover:bg-slate-800/60 hover:text-slate-100'} aria-pressed={brushMode === 'inspect'} disabled={disabled} onClick={() => onBrushModeChange('inspect')}><Eye className="size-3.5" />Inspect</Button>
      <Button type="button" size="sm" variant={brushMode === 'raise' ? 'secondary' : 'ghost'} className={brushMode === 'raise' ? 'bg-slate-800/80 text-slate-100 hover:bg-slate-700/80 hover:text-slate-100' : 'text-slate-100 hover:bg-slate-800/60 hover:text-slate-100'} aria-pressed={brushMode === 'raise'} disabled={disabled} onClick={() => onBrushModeChange('raise')}><Mountain className="size-3.5" />Raise</Button>
      <Button type="button" size="sm" variant={brushMode === 'lower' ? 'secondary' : 'ghost'} className={brushMode === 'lower' ? 'bg-slate-800/80 text-slate-100 hover:bg-slate-700/80 hover:text-slate-100' : 'text-slate-100 hover:bg-slate-800/60 hover:text-slate-100'} aria-pressed={brushMode === 'lower'} disabled={disabled} onClick={() => onBrushModeChange('lower')}><Pickaxe className="size-3.5" />Lower</Button>
      <Button type="button" size="sm" variant={brushMode === 'straight' && !shapeActive ? 'secondary' : 'ghost'} className={brushMode === 'straight' && !shapeActive ? 'bg-slate-800/80 text-slate-100 hover:bg-slate-700/80 hover:text-slate-100' : 'text-slate-100 hover:bg-slate-800/60 hover:text-slate-100'} aria-pressed={brushMode === 'straight' && !shapeActive} disabled={disabled} onClick={() => onBrushModeChange('straight')}><Ruler className="size-3.5" />Straight</Button>
      <Button type="button" size="sm" variant={shapeActive ? 'secondary' : 'ghost'} className={shapeActive ? 'bg-slate-800/80 text-slate-100 hover:bg-slate-700/80 hover:text-slate-100' : 'text-slate-100 hover:bg-slate-800/60 hover:text-slate-100'} aria-pressed={shapeActive} disabled={disabled} onClick={onShape}><Pentagon className="size-3.5" />Shape</Button>
      <Button type="button" size="sm" variant={brushMode === 'freeform' ? 'secondary' : 'ghost'} className={brushMode === 'freeform' ? 'bg-slate-800/80 text-slate-100 hover:bg-slate-700/80 hover:text-slate-100' : 'text-slate-100 hover:bg-slate-800/60 hover:text-slate-100'} aria-pressed={brushMode === 'freeform'} disabled={disabled} onClick={() => onBrushModeChange('freeform')}><PenLine className="size-3.5" />Freeform</Button>
      <Button type="button" size="icon-sm" variant={showGrid ? 'secondary' : 'ghost'} className="text-slate-100 hover:bg-slate-800/60 hover:text-slate-100" aria-label="Show grid" title="Show grid" aria-pressed={showGrid} onClick={() => setShowGrid(value => !value)}><Grid2X2 className="size-4" /></Button>
      <Button type="button" size="icon-sm" variant="ghost" className="text-slate-100 hover:bg-slate-800/60 hover:text-slate-100" aria-label="Undo" title="Undo" disabled={undoDisabled} onClick={onUndo}><Undo2 className="size-4" /></Button>
      <Button type="button" size="icon-sm" variant="ghost" className="text-slate-100 hover:bg-slate-800/60 hover:text-slate-100" aria-label="Redo" title="Redo" disabled={redoDisabled} onClick={onRedo}><Redo2 className="size-4" /></Button>
      <Button type="button" size="icon-sm" variant="ghost" className="border border-emerald-500/50 text-emerald-600 hover:bg-slate-800/60 hover:text-emerald-500 dark:text-emerald-400" aria-label="Save Changes" title="Save Changes" disabled={saveDisabled} onClick={onSave}><Save className="size-4" /></Button>
    </div>
  </div>;
}
