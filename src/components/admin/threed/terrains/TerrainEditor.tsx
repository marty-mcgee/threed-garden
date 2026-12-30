'use client';

import { DuplicateSavedObject } from '@/components/admin/threed/DuplicateSavedObject';
import { useEffect, useId, useMemo, useReducer, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronRight, ExternalLink, MapPin, Mountain, Plus, Save, X } from 'lucide-react';
import { AdminWorkspaceHeader, AdminWorkspaceLink } from '@/components/admin/layout/AdminWorkspaceHeader';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { TerrainGenerationDialog } from './TerrainGenerationDialog';
import { TerrainHelp } from './TerrainHelp';
import { TerrainSummary } from '@/components/threed/terrains/TerrainSummary';
import { TerrainShapeDialog } from './TerrainShapeDialog';
import { StraightGradeControls } from './StraightGradeControls';
import { gradeTouchesSite, planEndpoints, straightGradeDraft, straightGradeRun, straightGradeSection, type StraightGradeDraft } from './straight-grade';
import { formatTerrainMeasurement, previewImportedBandColors, terrainPreviewSurface } from './terrain-preview';
import type { ColorCollection } from '@/components/threed/shared/ThreeDColorPicker';
import { Input } from '@/components/ui/input';
import { parseProjectGroundMapTransform } from '@/libraries/services/threed/ground-maps/project-ground-map-core';
import { useSession } from 'next-auth/react';
import { defaultTerrainStyle, gradePerimeterSides, terrainLevelPreview, terrainSaveGridError, parseTerrainSite, parseTerrainPlacement, type TerrainSite, defaultTerrainBrushSettings, parseTerrainBrushSettings, type TerrainBrushSettings, defaultTerrainEditorPanels, type TerrainEditorPanels, generateTerrainDefinition, maxTerrainOperations, parseTerrainDefinition, updateTerrainAuthoring, type TerrainPreviewCamera, type TerrainDefinition, type TerrainDrawing } from '@/libraries/services/threed/terrains/terrain-core';
import { TerrainCanvas } from './TerrainCanvas';
import { TerrainColors } from './TerrainColors';
import { TerrainStyleControls, terrainStyleHelp } from './TerrainStyleControls';

interface Props {
  recordId?: number;
}

const root = '/admin/threed/terrains';
const historyLimit = 30;

interface TerrainHistoryEntry {
  definition: TerrainDefinition;
  palette: TerrainDefinition['appearance']['elevationColors'];
}

// Off uses the plain surface in the definition. Retain the exact palette
// beside that definition so Undo, Redo and edits while off all restore it.
function terrainHistoryEntry(definition: TerrainDefinition, previous?: TerrainHistoryEntry): TerrainHistoryEntry {
  return {
    definition,
    palette: definition.appearance.elevationColors ?? previous?.palette
      ?? (definition.appearance.site?.perimeter ? terrainLevelPreview(definition) : undefined),
  };
}

interface TerrainHistory {
  past: TerrainHistoryEntry[];
  present: TerrainHistoryEntry;
  future: TerrainHistoryEntry[];
}

type TerrainHistoryAction =
  | { type: 'load'; definition: TerrainDefinition }
  | { type: 'commit'; definition: TerrainDefinition }
  | { type: 'undo' }
  | { type: 'redo' };

function terrainHistoryReducer(state: TerrainHistory, action: TerrainHistoryAction): TerrainHistory {
  if (action.type === 'load') return {
    past: [],
    present: terrainHistoryEntry(action.definition),
    future: [],
  };
  if (action.type === 'commit') {
    if (action.definition === state.present.definition) return state;
    return {
      past: [...state.past, state.present].slice(-historyLimit),
      present: terrainHistoryEntry(action.definition, state.present),
      future: [],
    };
  }
  if (action.type === 'undo') {
    if (state.past.length === 0) return state;
    return {
      past: state.past.slice(0, -1),
      present: state.past[state.past.length - 1],
      future: [state.present, ...state.future].slice(0, historyLimit),
    };
  }
  if (state.future.length === 0) return state;
  return {
    past: [...state.past, state.present].slice(-historyLimit),
    present: state.future[0],
    future: state.future.slice(1),
  };
}

function TerrainEditorPanel({ label, title, help, children, open, onOpenChange, disabled }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  disabled?: boolean;
  label: string;
  title: string;
  help?: ReactNode;
  children: ReactNode;
}) {
  const contentId = useId();
  return <section aria-label={label} className="admin-editor-panel rounded-lg border px-2 py-1">
    <div className="flex flex-wrap items-center gap-1">
      <h2 className="min-w-0 flex-1"><TerrainHelp content={help}><Button type="button" variant="ghost" className="h-6 w-full justify-start gap-1 p-0 text-left text-xs font-semibold hover:bg-transparent has-[>svg]:px-0" aria-expanded={open} aria-controls={contentId} disabled={disabled} onClick={() => onOpenChange(!open)}><ChevronRight className={`size-3.5 transition-transform ${open ? 'rotate-90' : ''}`} />{title}</Button></TerrainHelp></h2>
    </div>
    <div id={contentId} hidden={!open} className="space-y-1 pt-1">{children}</div>
  </section>;
}

export function TerrainEditor({ recordId }: Props) {
  const router = useRouter();
  const [name, setName] = useState('New Terrain');
  const [history, dispatchHistory] = useReducer(terrainHistoryReducer, undefined, () => ({
    past: [],
    present: terrainHistoryEntry(generateTerrainDefinition(1)),
    future: [],
  }));
  const { definition } = history.present;
  const preview = useMemo(() => terrainPreviewSurface(definition), [definition]);
  // The editor draws in grid-local coordinates. Report the revision's world placement.
  const summarySurface = useMemo(() => ({
    name,
    definition,
    placement: preview.placement,
  }), [name, definition, preview]);
  const [revision, setRevision] = useState<number | null>(null);
  const [savedDefinition, setSavedDefinition] = useState<TerrainDefinition | null>(null);
  const [cameraDraft, setCameraDraft] = useState<TerrainPreviewCamera>();
  const [editorPanels, setEditorPanels] = useState<TerrainEditorPanels>(defaultTerrainEditorPanels);
  const [savedPanels, setSavedPanels] = useState<TerrainEditorPanels>(defaultTerrainEditorPanels);
  const [savedCamera, setSavedCamera] = useState<TerrainPreviewCamera>();
  const [restoredCamera, setRestoredCamera] = useState<TerrainPreviewCamera>();
  const [savedName, setSavedName] = useState<string | null>(null);
  const [newTerrainDialog, setNewTerrainDialog] = useState<'closed' | 'review' | 'save'>('closed');
  const [copyName, setCopyName] = useState<string | null>(null);
  const [suggestedCopyName, setSuggestedCopyName] = useState('');
  const [copyId, setCopyId] = useState<number>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [recoveryRequired, setRecoveryRequired] = useState(false);
  const [brushMode, setBrushMode] = useState<'inspect' | 'raise' | 'lower' | 'straight' | 'freeform'>('inspect');
  const [savedBrushSettings, setSavedBrushSettings] = useState<TerrainBrushSettings>(defaultTerrainBrushSettings);
  const [brushRadius, setBrushRadius] = useState('4');
  const [brushStrength, setBrushStrength] = useState('0.5');
  const [brushFeather, setBrushFeather] = useState('50');
  const [gradeDraft, setGradeDraft] = useState(() => straightGradeDraft(defaultTerrainBrushSettings()));
  const [squareEnds, setSquareEnds] = useState(true);
  const [followPerimeter, setFollowPerimeter] = useState<boolean | undefined>(true);
  const [outline, setOutline] = useState<TerrainDrawing['outline']>();
  const [editingShape, setEditingShape] = useState(false);
  const [showGrade, setShowGrade] = useState(true);
  const [pathStartHeight, setPathStartHeight] = useState('2');
  const [pathEndHeight, setPathEndHeight] = useState('2');
  const [fillArea, setFillArea] = useState(false);
  const [drawnPath, setDrawnPath] = useState<{ xM: number; zM: number; yM: number }[]>([]);
  const [selectedDrawingId, setSelectedDrawingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [colorsPending, setColorsPending] = useState(false);
  const [stylePending, setStylePending] = useState(false);
  const [loading, setLoading] = useState(Boolean(recordId));
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!recordId) return;
    const controller = new AbortController();
    setLoading(true);
    setCopyName(null);
    setSuggestedCopyName('');
    setCopyId(undefined);
    setError('');
    void fetch(`/api/threed/terrains?id=${recordId}`, { cache: 'no-store', signal: controller.signal })
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not open Terrain.');
        const latest = result.data.revisions?.[0];
        if (!latest) throw new Error('Terrain has no saved revision.');
        if (controller.signal.aborted) return;
        setName(result.data.name);
        setRevision(latest.revision);
        let saved: TerrainDefinition;
        try {
          saved = parseTerrainDefinition({
            formatVersion: latest.formatVersion,
            widthM: latest.widthM,
            lengthM: latest.lengthM,
            columns: latest.columns,
            rows: latest.rows,
            heightsM: latest.heightsM,
            appearance: latest.appearance,
          });
        } catch (cause) {
          setRecoveryRequired(true);
          throw new Error(`Saved Terrain revision ${latest.revision} cannot be opened: ${cause instanceof Error ? cause.message : 'invalid data'}. The saved revision is retained. Generate a valid height grid, then Save Changes to create a new revision, or retry opening it.`);
        }
        const brush = saved.appearance.brushSettings ?? defaultTerrainBrushSettings();
        setSavedBrushSettings(brush);
        setGradeDraft(straightGradeDraft(brush));
        setBrushRadius(String(brush.radiusM));
        setBrushStrength(String(brush.strengthM));
        setBrushFeather(String(brush.feather * 100));
        setPathStartHeight(String(brush.startHeightM));
        setPathEndHeight(String(brush.endHeightM));
        setFillArea(brush.fillArea);
        setEditorPanels(saved.appearance.editorPanels ?? defaultTerrainEditorPanels());
        setSavedPanels(saved.appearance.editorPanels ?? defaultTerrainEditorPanels());
        setCameraDraft(saved.appearance.previewCamera);
        setSavedCamera(saved.appearance.previewCamera);
        setRestoredCamera(saved.appearance.previewCamera);
        dispatchHistory({
          type: 'load',
          definition: saved,
        });
        const preview = previewImportedBandColors(saved);
        if (preview !== saved) {
          dispatchHistory({
            type: 'commit',
            definition: preview,
          });
          setMessage('Previewing default elevation colors. Use Undo to restore the saved colors or Save Changes to keep these.');
        } else {
          setMessage('');
        }
        setSavedDefinition(saved);
        setSavedName(result.data.name);
        setRecoveryRequired(false);
      })
      .catch(cause => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not open Terrain.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [recordId, loadAttempt]);

  function commitDefinition(next: TerrainDefinition) {
    dispatchHistory({ type: 'commit', definition: next });
  }

  function stepHistory(direction: 'undo' | 'redo') {
    const next = direction === 'undo' ? history.past.at(-1) : history.future[0];
    if (!next || busy || loading) return;
    dispatchHistory({ type: direction });
    const drawing = next.definition.appearance.authoring?.operations.find(operation => operation.type === 'path' && operation.drawing.id === selectedDrawingId);
    if (drawing?.type === 'path') {
      selectDrawing(drawing.drawing);
    } else {
      clearDrawing();
    }
    setError('');
    setMessage(direction === 'undo' ? 'Terrain edit undone. Save Changes to retain this state.' : 'Terrain edit redone. Save Changes to retain this state.');
  }

  function applyGeneratedTerrain(next: TerrainDefinition) {
    if (busy || loading) return;
    setError('');
    if (recoveryRequired) {
      // An unreadable revision has no valid base to return to with Undo.
      dispatchHistory({
        type: 'load',
        definition: next,
      });
      setRecoveryRequired(false);
    } else if (next === definition) {
      setMessage('These settings already produce the current Terrain.');
      return;
    } else {
      commitDefinition(next);
    }
    setMessage('Terrain generated. Use Save Changes to keep the new base.');
  }

  function sculpt(xM: number, zM: number) {
    try {
      const radius = Number(brushRadius);
      const strength = Number(brushStrength);
      if (!Number.isFinite(radius) || radius <= 0 || radius > 1000) throw new Error('Brush radius must be between 0 and 1000 metres.');
      if (!Number.isFinite(strength) || strength <= 0 || strength > 100) throw new Error('Brush height must be between 0 and 100 metres.');
      if (Math.abs(xM) > 1000 || Math.abs(zM) > 1000) throw new Error('Terrain edits must remain within 1000 m of the base grid center on each axis.');
      const operations = definition.appearance.authoring?.operations ?? [];
      commitDefinition(updateTerrainAuthoring(definition, [
        ...operations,
        {
          type: 'brush',
          stroke: {
            xM,
            zM,
            radiusM: radius,
            changeM: brushMode === 'raise' ? strength : -strength,
          },
        },
      ]));
      setError('');
      setMessage('Terrain sculpted. Save Changes to create a new revision.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sculpt Terrain.');
    }
  }

  function changeBrushMode(mode: typeof brushMode) {
    if (mode === 'straight' && brushMode === 'straight' && outline) {
      clearDrawing();
    }
    setBrushMode(mode);
  }

  function clearDrawing() {
    setDrawnPath([]);
    setSelectedDrawingId(null);
    setOutline(undefined);
    setSquareEnds(true);
    setFollowPerimeter(true);
    if (outline) setGradeDraft(straightGradeDraft(defaultTerrainBrushSettings()));
  }

  const selectedPath = definition.appearance.authoring?.operations.find(operation =>
    operation.type === 'path' && operation.drawing.id === selectedDrawingId);
  const selectedDrawing = selectedPath?.type === 'path' ? selectedPath.drawing : undefined;
  const straight = brushMode === 'straight';
  const grade = straight ? straightGradeSection(gradeDraft, selectedDrawing) : undefined;
  const hasGrade = selectedDrawing ? selectedDrawing.mode === 'straight' : straight || outline;
  const gradeRun = hasGrade
    ? straightGradeRun(preview.definition, drawnPath, squareEnds) : undefined;
  const missesTerrain = !!gradeRun && !!grade && !gradeTouchesSite(preview.definition, drawnPath, grade.radiusM, squareEnds, outline);
  const gradePreview = gradeRun && grade && showGrade ? {
    ...grade,
    squareEnds,
    outline,
    perimeterSides: squareEnds && followPerimeter !== undefined
      ? gradePerimeterSides(preview.definition, drawnPath, grade.radiusM, outline)
      : undefined,
    points: drawnPath,
  } : undefined;

  const currentShape = gradeRun ? {
    points: drawnPath,
    radiusM: grade?.radiusM ?? Number(gradeDraft.width) / 2,
    outline,
  } : undefined;

  // A saved grade may have a wider footprint than its replacement. Replay
  // the other operations once while reshaping so old caps don't show through
  // the cyan footprint. Keep the actual draft, history and Save source intact.
  const replacingGrade = selectedDrawing?.mode === 'straight' && (editingShape || (gradePreview && (
    squareEnds !== !!selectedDrawing.squareEnds || outline !== selectedDrawing.outline || followPerimeter !== selectedDrawing.followPerimeter
    || gradePreview.radiusM !== selectedDrawing.radiusM
    || drawnPath.some((p, i) => p.xM !== selectedDrawing.points[i]?.xM || p.zM !== selectedDrawing.points[i]?.zM)
  )));
  const previewBase = useMemo(() => {
    const operations = definition.appearance.authoring?.operations;
    if (!replacingGrade || !operations) return preview;
    const others = operations.filter(op => op.type !== 'path' || op.drawing.id !== selectedDrawingId);
    return terrainPreviewSurface(updateTerrainAuthoring(definition, others));
  }, [definition, preview, replacingGrade, selectedDrawingId]);

  function updateGradeDraft(draft: StraightGradeDraft) {
    setGradeDraft(draft);
    setShowGrade(true);
  }

  function applyPath() {
    if (!canApplyPath) return;
    try {
      const radius = grade?.radiusM ?? Number(brushRadius);
      const feather = grade?.feather ?? Number(brushFeather) / 100;
      const startHeight = Number(pathStartHeight);
      const endHeight = brushMode === 'freeform' && fillArea ? startHeight : Number(pathEndHeight);
      const drawing: TerrainDrawing = {
        id: selectedDrawingId ?? crypto.randomUUID(),
        mode: brushMode === 'straight' ? 'straight' : 'freeform',
        ...(straight && squareEnds ? { squareEnds: true } : {}),
        ...(straight && followPerimeter !== undefined ? { followPerimeter } : {}),
        ...(straight && outline ? { outline } : {}),
        points: drawnPath.map(point => ({ xM: point.xM, zM: point.zM })),
        radiusM: radius,
        startHeightM: startHeight,
        endHeightM: endHeight,
        feather,
        hidden: false,
        ...(brushMode === 'freeform' && fillArea ? { fillArea: true } : {}),
      };
      const operations = definition.appearance.authoring?.operations ?? [];
      const existing = operations.findIndex(operation => operation.type === 'path' && operation.drawing.id === selectedDrawingId);
      const updated = [...operations];
      if (existing >= 0) updated[existing] = { type: 'path', drawing };
      else updated.push({ type: 'path', drawing });
      const next = updateTerrainAuthoring(definition, updated);
      commitDefinition(next);
      setSelectedDrawingId(drawing.id);
      if (straight) setShowGrade(false);
      setError('');
      setMessage('Terrain drawing applied. It remains editable; Save Changes to retain it in the next revision.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not shape Terrain path.');
    }
  }

  function selectDrawing(drawing: TerrainDrawing) {
    setSelectedDrawingId(drawing.id);
    setOutline(drawing.outline);
    setFollowPerimeter(drawing.followPerimeter);
    setFillArea(drawing.fillArea ?? false);
    setBrushMode(drawing.mode);
    setDrawnPath(drawing.points.map(point => ({ ...point, yM: 0 })));
    if (drawing.mode === 'straight') {
      setSquareEnds(drawing.squareEnds === true);
      updateGradeDraft(straightGradeDraft(drawing));
    } else {
      setBrushRadius(String(drawing.radiusM));
      setBrushFeather(String(drawing.feather * 100));
    }
    setPathStartHeight(String(drawing.startHeightM));
    setPathEndHeight(String(drawing.endHeightM));
  }

  function moveDrawingPoint(id: string, index: number, xM: number, zM: number) {
    try {
      const operations = definition.appearance.authoring?.operations ?? [];
      const original = operations.find(operation => operation.type === 'path' && operation.drawing.id === id);
      if (original?.type !== 'path' || !original.drawing.points[index]) return;
      if (original.drawing.mode === 'straight') {
        const saved = original.drawing;
        const points = drawnPath.map((point, i) => i === index ? { xM, zM } : point);
        const surface = preview.definition;
        const outside = planEndpoints(surface, points).some(p =>
          Math.abs(p.x) > surface.widthM / 2 || Math.abs(p.z) > surface.lengthM / 2);
        // Keep both grips together until Apply when positioning an overhang
        // or editing the width. Never replay a stale opposite endpoint.
        if (outside || points.some((p, i) => i !== index && (p.xM !== saved.points[i]?.xM || p.zM !== saved.points[i]?.zM))
          || Boolean(saved.squareEnds) !== squareEnds || saved.outline !== outline || saved.followPerimeter !== followPerimeter
          || grade?.radiusM !== saved.radiusM || grade.feather !== saved.feather
          || Number(pathStartHeight) !== saved.startHeightM || Number(pathEndHeight) !== saved.endHeightM
          || !straightGradeRun(surface, points, squareEnds) || !gradeTouchesSite(surface, points, grade.radiusM, squareEnds, outline)) {
          setShowGrade(true);
          setMessage('Endpoints adjusted. Choose Apply elevation to update the drawing.');
          return;
        }
      }
      if (original.drawing.points[index].xM === xM && original.drawing.points[index].zM === zM) return;
      const updated = operations.map(operation => {
        if (operation.type !== 'path' || operation.drawing.id !== id) return operation;
        return {
          type: 'path' as const,
          drawing: {
            ...operation.drawing,
            points: operation.drawing.points.map((point, pointIndex) => pointIndex === index ? { xM, zM } : point),
          },
        };
      });
      commitDefinition(updateTerrainAuthoring(definition, updated));
      setDrawnPath(current => current.map((point, pointIndex) => pointIndex === index ? { ...point, xM, zM } : point));
      setMessage('Drawing reshaped. Save Changes to retain the new elevation.');
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reshape Terrain drawing.');
    }
  }

  function changeDrawing(id: string, action: 'hide' | 'delete') {
    const operations = definition.appearance.authoring?.operations ?? [];
    const updated = action === 'delete'
      ? operations.filter(operation => operation.type !== 'path' || operation.drawing.id !== id)
      : operations.map(operation => operation.type === 'path' && operation.drawing.id === id
        ? { type: 'path' as const, drawing: { ...operation.drawing, hidden: !operation.drawing.hidden } }
        : operation);
    try {
      commitDefinition(updateTerrainAuthoring(definition, updated));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not change Terrain drawing.');
      return;
    }
    if (selectedDrawingId === id) clearDrawing();
    setMessage(action === 'delete' ? 'Drawing removed. Save Changes to retain the change.' : 'Drawing visibility changed. Save Changes to retain it.');
  }

  const [sourceProject, setSourceProject] = useState('');
  const { data: session } = useSession();
  const palette = definition.appearance.elevationColors;
  const collection: ColorCollection = {
    userId: session?.user?.id,
    label: 'Colors in this Terrain',
    colors: [
      definition.appearance.color,
      definition.appearance.style?.background ?? defaultTerrainStyle().background,
      ...(palette ? [palette.waterColor, ...palette.bands.map(band => band.color)] : []),
    ],
  };
  const site = definition.appearance.site;
  const perimeter = site?.perimeter;

  function applySite(value: TerrainSite, initializeColors = false) {
    commitDefinition({
      ...definition,
      appearance: {
        ...definition.appearance,
        site: parseTerrainSite(value),
        ...(initializeColors && { elevationColors: history.present.palette ?? terrainLevelPreview(definition) }),
      },
    });
    setCopyId(undefined);
    setError('');
  }

  async function importSite() {
    if (!recordId || busy || !/^[1-9][0-9]*$/.test(sourceProject)) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/map/threed?projectId=' + sourceProject, { cache: 'no-store' });
      if (!response.ok) throw new Error('Could not read the saved Project.');
      const context = (await response.json()).projectContext;
      const placement = parseTerrainPlacement(context?.terrain?.placement);
      if (!placement || placement.terrainId !== recordId || placement.terrainRevision !== revision) {
        throw new Error('The Project must use this Terrain and revision.');
      }
      const map = parseProjectGroundMapTransform(context.viewState?.threeD?.groundMap);
      const unit = context.metersPerSceneUnit;
      if (!map.groundMapId || !Number.isFinite(unit) || unit <= 0) throw new Error('Save a Ground Map in the Project first.');
      applySite({
        centerXM: placement.centerXM,
        centerZM: placement.centerZM,
        rotationYDeg: placement.rotationYDeg,
        scale: placement.scale,
        perimeter: {
          centerXM: map.centerX * unit,
          centerZM: map.centerZ * unit,
          widthM: map.width * unit,
          lengthM: map.length * unit,
          rotationYDeg: map.rotationY,
        },
      }, true);
      const angle = placement.rotationYDeg * Math.PI / 180;
      const dx = (map.centerX * unit - placement.centerXM) / placement.scale;
      const dz = (map.centerZ * unit - placement.centerZM) / placement.scale;
      const x = dx * Math.cos(angle) - dz * Math.sin(angle);
      const z = dx * Math.sin(angle) + dz * Math.cos(angle);
      const radius = Math.max(Math.hypot(map.width, map.length) * unit / (2 * placement.scale),
        Math.hypot(x, z) + Math.hypot(definition.widthM, definition.lengthM) / 2);
      const camera: TerrainPreviewCamera = {
        target: [x, 0, z],
        position: [x + radius * 1.5, radius * 1.9, z + radius * 1.5],
        fov: 48,
        zoom: 1,
      };
      setRestoredCamera(camera);
      setCameraDraft(camera);
      setSuggestedCopyName((name.slice(0, 220) + ' - Project ' + sourceProject).slice(0, 255));
      setMessage('Alignment ready. Use Placement → Save Current Terrain As… to create a separate Terrain.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read Project alignment.');
    } finally {
      setBusy(false);
    }
  }

  async function save(asCopy = false) {
    if (asCopy ? copyDisabled : saveDisabled) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/threed/terrains', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: asCopy ? copyName?.trim() : name,
          definition: {
            ...definition,
            appearance: {
              ...definition.appearance,
              ...(cameraDraft ? { previewCamera: cameraDraft } : {}),
              editorPanels,
              brushSettings,
            },
          },
          ...(recordId && !asCopy ? { terrainId: recordId, expectedRevision: revision } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Could not save Terrain.');
      if (asCopy) {
        if (!Number.isSafeInteger(result.data?.id) || result.data.id <= 0 || result.data.id === recordId || result.data.revision !== 1) {
          throw new Error('Could not confirm the new Terrain. Check All Terrains before retrying.');
        }
        setCopyId(result.data.id);
        setCopyName(null);
        setSuggestedCopyName('');
        setMessage('New Terrain saved. Select it in the Project and use Save Project to assign it.');
        return;
      }
      setRevision(result.data.revision);
      setSavedDefinition(definition);
      setSavedCamera(cameraDraft);
      setSavedPanels(editorPanels);
      if (brushSettings) setSavedBrushSettings(brushSettings);
      setSavedName(name);
      setRecoveryRequired(false);
      setMessage(`Terrain saved as revision ${result.data.revision}.`);
      if (!recordId) router.replace(`${root}/${result.data.id}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save Terrain. Your draft is retained.');
    } finally {
      setBusy(false);
    }
  }

  let brushSettings: TerrainBrushSettings | undefined;
  let brushSettingsError = '';
  try {
    if ([brushRadius, brushStrength, brushFeather, pathStartHeight, pathEndHeight].some(value => !value.trim())) throw new Error('Complete all Terrain editing values before saving.');
    brushSettings = parseTerrainBrushSettings({
      radiusM: Number(brushRadius),
      strengthM: Number(brushStrength),
      feather: Number(brushFeather) / 100,
      startHeightM: Number(pathStartHeight),
      endHeightM: Number(pathEndHeight),
      fillArea,
    });
  } catch (cause) {
    brushSettingsError = cause instanceof Error ? cause.message : 'Invalid Terrain editing values.';
  }
  const hasChanges = !recordId || name !== savedName || definition !== savedDefinition || JSON.stringify(cameraDraft) !== JSON.stringify(savedCamera) || JSON.stringify(editorPanels) !== JSON.stringify(savedPanels) || JSON.stringify(brushSettings) !== JSON.stringify(savedBrushSettings);
  const invalidDraft = colorsPending || stylePending || Boolean(brushSettingsError) || busy || loading || Boolean(recordId && revision === null) || recoveryRequired;
  const requiresCopy = Boolean(recordId && perimeter && JSON.stringify(perimeter) !== JSON.stringify(savedDefinition?.appearance.site?.perimeter));
  const gridError = terrainSaveGridError(definition.columns, definition.rows);
  const saveDisabled = invalidDraft || Boolean(gridError) || !hasChanges || requiresCopy;
  const sameName = copyName?.trim() === savedName;
  const copyDisabled = invalidDraft || Boolean(gridError) || !copyName?.trim() || sameName;
  const recordUnavailable = Boolean(recordId && !loading && revision === null);

  const canApplyPath = !busy && !brushSettingsError && (straight
    ? Boolean(gradeRun && grade && !missesTerrain)
    : !outline && selectedDrawing?.mode !== 'straight' && drawnPath.length >= 2);
  const plateau = brushMode === 'freeform' && fillArea;
  const elevationFields = <>
    <label className="block">
      <TerrainHelp content="Elevation at the start of the line, in metres. Use different start and end elevations for a gradual slope.">
        <span tabIndex={0} className="cursor-help">Start elevation (m)</span>
      </TerrainHelp>
      <Input type="number" min="-1000" max="1000" step="0.1" disabled={busy} value={pathStartHeight}
        onChange={event => setPathStartHeight(event.target.value)} />
    </label>
    <label className="block">
      <TerrainHelp content={plateau ? 'A filled plateau uses the start elevation throughout.' : 'Elevation at the end of the line, in metres.'}>
        <span tabIndex={0} className="cursor-help">End elevation (m)</span>
      </TerrainHelp>
      <Input type="number" min="-1000" max="1000" step="0.1" disabled={busy || plateau} value={plateau ? pathStartHeight : pathEndHeight}
        onChange={event => setPathEndHeight(event.target.value)} />
    </label>
  </>;
  const drawingActions = <div className="flex flex-wrap items-center gap-1">
    <Button type="button" size="xs" variant="success" disabled={!canApplyPath} onClick={applyPath}>Apply elevation</Button>
    <Button type="button" size="xs" variant="outline" disabled={busy || drawnPath.length === 0} onClick={clearDrawing}>Clear draft</Button>
  </div>;

  function currentTerrainStatus() {
    if (busy) return 'Saving changes…';
    if (recordUnavailable || recoveryRequired) return 'The saved Terrain could not be opened for editing.';
    if (gridError) return gridError;
    if (requiresCopy) return 'To keep the imported perimeter, use Placement → Save Current Terrain As…';
    if (!name.trim()) return 'Enter a Terrain name before saving.';
    if (invalidDraft) return 'Complete the unfinished fields in the editor before saving.';
    if (hasChanges) return 'You have unsaved changes.';
    return `Saved as revision ${revision}.`;
  }

  const newTerrain = recordId && <Dialog open={newTerrainDialog !== 'closed'} onOpenChange={open => {
    if (!busy) setNewTerrainDialog(open ? 'review' : 'closed');
  }}>
    <DialogTrigger asChild>
      <Button type="button" variant="success" size="sm" className="h-7 px-2 text-xs" disabled={busy || loading}>
        <Plus aria-hidden="true" className="size-4" />New Terrain
      </Button>
    </DialogTrigger>
    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md" showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>New Terrain</DialogTitle>
        <DialogDescription>
          Start a new Terrain in a separate tab. This editor stays open with your current changes.
        </DialogDescription>
      </DialogHeader>
      <div className="grid min-w-0 gap-2 rounded-lg border bg-muted/30 p-3 text-sm">
        <p className="break-words font-medium">{name.trim() || savedName || `Terrain #${recordId}`}</p>
        {newTerrainDialog === 'save' && error
          ? <p role="alert" className="text-destructive">{error}</p>
          : <p role="status" className="text-muted-foreground">{currentTerrainStatus()}</p>}
        {drawnPath.length > 0 && !selectedDrawingId && <p className="text-muted-foreground">
          Use Apply elevation in the editor to include the new drawing in a save.
        </p>}
        <Button type="button" size="sm" variant="outline" className="justify-self-start" disabled={saveDisabled || !name.trim()}
          onClick={() => {
            setNewTerrainDialog('save');
            void save();
          }}>
          <Save aria-hidden="true" />Save Existing Terrain
        </Button>
      </div>
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={busy} autoFocus>Cancel</Button>
        </DialogClose>
        {busy
          ? <Button type="button" variant="success" disabled><ExternalLink aria-hidden="true" />Open in a New Tab</Button>
          : <DialogClose asChild>
            <Button asChild variant="success">
              <a href={`${root}/new`} target="_blank" rel="noopener noreferrer">
                <ExternalLink aria-hidden="true" />Open in a New Tab
              </a>
            </Button>
          </DialogClose>}
      </DialogFooter>
    </DialogContent>
  </Dialog>;

  const placement = !loading && !recordUnavailable && <Popover>
    <PopoverTrigger asChild>
      <Button type="button" variant="outline" size="sm" className="h-7 px-2 text-xs" disabled={busy}>
        <MapPin aria-hidden="true" className="size-4" />Placement
      </Button>
    </PopoverTrigger>
    <PopoverContent aria-label="Terrain placement and perimeter" align="end" sideOffset={6} collisionPadding={8}
        className="z-40 max-h-[var(--radix-popover-content-available-height)] max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain p-3 text-xs [&_input]:h-7 [&_input]:px-2 [&_input]:text-xs"
        onOpenAutoFocus={event => {
          // Keep the first help tooltip closed until the user asks for it.
          if (event.target instanceof HTMLElement) {
            event.preventDefault();
            event.target.querySelector('input')?.focus();
          }
        }}
        onInteractOutside={event => {
          if (busy || copyName !== null) event.preventDefault();
        }}
        onEscapeKeyDown={event => {
          if (busy || copyName !== null) event.preventDefault();
        }}>
        <PopoverClose asChild>
          <Button type="button" size="icon-xs" variant="ghost" className="absolute right-2 top-3" aria-label="Close placement" disabled={busy}>
            <X aria-hidden="true" />
          </Button>
        </PopoverClose>
        <fieldset disabled={busy} className="min-w-0 space-y-2">
          <legend className="flex items-center gap-1 pr-6 font-semibold">
            Terrain placement and perimeter
            <ModelFieldHelp label="Terrain placement and perimeter">
              Placement applies when a Project selects this revision. Raise, Lower and drawings work across the entire Terrain, including imported map areas.
              {recordId && ' Import saved map reads the Ground Map from a Project using this Terrain and revision.'}
            </ModelFieldHelp>
          </legend>
          {recordId && <div className="flex items-end gap-2">
            <label className="min-w-0">Project ID
              <Input inputMode="numeric" value={sourceProject} onChange={event => setSourceProject(event.target.value)} />
            </label>
            <Button type="button" size="sm" variant="outline" disabled={!/^[1-9][0-9]*$/.test(sourceProject) || invalidDraft}
              onClick={() => void importSite()}>Import saved map</Button>
          </div>}
          <div className="grid grid-cols-2 gap-2">
            {([
              ['centerXM', 'Center X (m)'],
              ['centerZM', 'Center Z (m)'],
              ['rotationYDeg', 'Rotation (degrees)'],
              ['scale', 'Scale'],
            ] as const).map(([field, label]) => {
              const value = site?.[field] ?? (field === 'scale' ? 1 : 0);
              return <label key={field + value}>{label}
                <Input type="number" step="any" defaultValue={value}
                  onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }}
                  onBlur={event => {
                    const input = event.currentTarget;
                    if (input.valueAsNumber === value) return;
                    try {
                      applySite({
                        centerXM: 0,
                        centerZM: 0,
                        rotationYDeg: 0,
                        scale: 1,
                        ...site,
                        [field]: input.valueAsNumber,
                      });
                    } catch (cause) {
                      input.value = String(value);
                      setError(cause instanceof Error ? cause.message : 'Invalid placement.');
                    }
                  }} />
              </label>;
            })}
          </div>
          {perimeter && <div className="flex items-center justify-between gap-1">
            <div className="flex items-center gap-1">
              Map perimeter
              <ModelFieldHelp label="Map perimeter">
                The imported map measures {formatTerrainMeasurement(perimeter.widthM)} &times; {formatTerrainMeasurement(perimeter.lengthM)} m.
                Its center is X {formatTerrainMeasurement(perimeter.centerXM)} m, Z {formatTerrainMeasurement(perimeter.centerZM)} m.
                The edges expand as needed to include the original grades.
              </ModelFieldHelp>
            </div>
            <span className="tabular-nums">{formatTerrainMeasurement(perimeter.rotationYDeg)}&deg;</span>
          </div>}
          {recordId && <>
            <div className="flex items-center gap-1">
              <Dialog open={copyName !== null} onOpenChange={open => {
                if (busy) return;
                if (open) setError('');
                setCopyName(open ? suggestedCopyName : null);
              }}>
                <DialogTrigger asChild>
                  <Button type="button" size="sm" disabled={invalidDraft || Boolean(gridError)}>Save Current Terrain As&hellip;</Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-sm" showCloseButton={!busy}>
                  <DialogTitle>Save Current Terrain As&hellip;</DialogTitle>
                  <DialogDescription>Choose a different name for the new Terrain.</DialogDescription>
                  <form className="space-y-3" onSubmit={event => {
                    event.preventDefault();
                    void save(true);
                  }}>
                    <label className="block space-y-1 text-sm">
                      <span>New Terrain name</span>
                      <Input required maxLength={255} value={copyName ?? ''} disabled={busy}
                        onChange={event => setCopyName(event.target.value)} />
                    </label>
                    {sameName && <p role="alert" className="text-sm text-destructive">Enter a name different from the original.</p>}
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <DialogFooter>
                      <DialogClose asChild><Button type="button" variant="outline" disabled={busy}>Cancel</Button></DialogClose>
                      <Button type="submit" variant="success" disabled={copyDisabled}>{busy ? 'Saving…' : 'Save copy'}</Button>
                    </DialogFooter>
                  </form>
                </DialogContent>
              </Dialog>
              <ModelFieldHelp label="Save Current Terrain As">
                The copy includes the current grades, placement and {palette ? 'Level Colors' : 'surface color'}.
                The original Terrain and its Project assignments stay unchanged.
              </ModelFieldHelp>
            </div>
            {copyId && <Link className="block underline" href={root + '/' + copyId}>Open new Terrain #{copyId}</Link>}
          </>}
        </fieldset>
    </PopoverContent>
  </Popover>;

  return <main className="flex h-full min-h-0 min-w-0 flex-col gap-2 overflow-hidden text-xs">
    <AdminWorkspaceHeader icon={Mountain} title={recordId ? 'Edit Terrain' : 'Add Terrain'} description="Create and revise a reusable ThreeD Terrain" showModuleAlbums={false} className="shrink-0">
      <ModelFieldHelp label="Terrain editor">Use Generate Terrain to set up a new base. To shape the existing surface, use Raise, Lower, Straight or Freeform. Save Changes creates a new revision, including the current editor camera view after orbit, pan or zoom. Projects keep their selected revision until changed in the Project.</ModelFieldHelp>
      <span className="rounded bg-muted px-2 py-0.5 text-muted-foreground">{revision ? `Revision ${revision}` : recordId ? loading ? 'Opening…' : 'Unavailable' : 'Local draft'}</span>
      {!recordUnavailable && (error || gridError || message) && <p role={error || gridError ? "alert" : "status"} className={`min-w-0 flex-1 ${error || gridError ? "text-destructive" : "text-emerald-500"}`}>{error || gridError || message}</p>}
      <div className="ml-auto flex flex-wrap gap-1">
        {!loading && !recordUnavailable && <TerrainGenerationDialog
          definition={definition}
          disabled={busy || colorsPending || stylePending}
          onGenerate={applyGeneratedTerrain}
        />}
        {placement}
        <AdminWorkspaceLink href={root} icon={Mountain}>All Terrains</AdminWorkspaceLink>
        {recordId && !loading && !recordUnavailable && <DuplicateSavedObject kind="terrain" sourceId={recordId} disabled={busy} />}
        {newTerrain}
      </div>
    </AdminWorkspaceHeader>
    {loading ? <p role="status">Opening Terrain…</p> : recordUnavailable ? <div role="alert" className="flex flex-wrap items-center gap-2 rounded-lg border p-3">
      <p>{error === 'Terrain not found' ? 'This Terrain record does not exist, or is not available for edit by this User.' : error || 'This Terrain could not be opened.'}</p>
      <Link className="font-medium underline underline-offset-2" href={root}>Back to All Terrains</Link>
      <Button type="button" size="xs" variant="outline" disabled={busy} onClick={() => setLoadAttempt(value => value + 1)}>Retry opening Terrain</Button>
    </div> : <div className="grid min-h-0 min-w-0 flex-1 gap-2 overflow-hidden grid-rows-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_16rem] lg:grid-rows-[minmax(0,1fr)] [&_input:not([type=checkbox])]:h-7 [&_input[type=text]]:px-2 [&_input[type=number]]:px-1.5 [&_input[type=color]]:w-10 [&_input[type=color]]:p-0.5 [&_input]:text-xs">
      <div className="flex min-h-0 min-w-0 flex-col gap-2">
      <div className="min-h-0 flex-1">
        {editingShape && <TerrainShapeDialog
          surface={previewBase.definition}
          existing={currentShape}
          onClose={() => setEditingShape(false)}
          onUse={shape => {
            if (!currentShape) setSelectedDrawingId(null);
            setBrushMode('straight');
            setSquareEnds(true);
            if (!currentShape || followPerimeter === undefined) setFollowPerimeter(true);
            setOutline(shape.outline);
            setDrawnPath(shape.points.map(point => ({
              ...point,
              yM: 0,
            })));
            const blend = Math.min(shape.radiusM, Math.max(0, Number(gradeDraft.blend) || 0));
            updateGradeDraft({
              width: String(2 * shape.radiusM),
              blend: String(Math.floor(blend * 10000) / 10000),
            });
            setEditingShape(false);
            setError('');
            setMessage('Shape ready. Check the elevations and choose Apply elevation.');
          }}
        />}
        <TerrainCanvas
          onShape={() => setEditingShape(true)}
          shapeActive={straight && !!outline}
          straightGrade={gradePreview}
          preview={previewBase}
          restoredCamera={restoredCamera}
          onCameraChange={setCameraDraft}
          fillArea={plateau}
          definition={definition}
          brushMode={brushMode}
          onBrushModeChange={changeBrushMode}
          onSculpt={sculpt}
          drawnPath={drawnPath}
          onDrawnPathChange={setDrawnPath}
          selectedDrawingId={selectedDrawingId}
          onDrawingStart={() => {
            setSelectedDrawingId(null);
            setOutline(undefined);
            if (selectedDrawingId || outline) setSquareEnds(true);
            if (selectedDrawingId || followPerimeter === undefined) setFollowPerimeter(true);
            if (straight) setShowGrade(true);
          }}
          onSelectDrawing={id => {
            const operation = definition.appearance.authoring?.operations.find(item => item.type === 'path' && item.drawing.id === id);
            if (operation?.type === 'path') selectDrawing(operation.drawing);
          }}
          onMoveDrawingPoint={moveDrawingPoint}
          onUndo={() => stepHistory('undo')}
          undoDisabled={busy || loading || history.past.length === 0}
          onRedo={() => stepHistory('redo')}
          redoDisabled={busy || loading || history.future.length === 0}
          onSave={() => void save()}
          saveDisabled={saveDisabled}
          disabled={busy}
        />
      </div>
    <footer aria-label="Terrain actions" className="admin-editor-actions shrink-0 rounded-lg border border-emerald-500/30 bg-emerald-50 p-2 dark:bg-emerald-950/50 [&_button]:h-8 [&_button]:text-xs">
      <Button variant="success" size="sm" disabled={saveDisabled} onClick={() => void save()}><Save className="size-4" />{busy ? 'Saving…' : 'Save Changes'}</Button>
    </footer>
      </div>
      {/* Contain absolutely positioned screen-reader labels within this scroll area. */}
      <div aria-label="Terrain controls" className="relative min-h-0 min-w-0 space-y-1 overflow-y-auto overscroll-contain">
        <section aria-label="Terrain details" className="admin-editor-panel rounded-lg border px-2 py-1">
          <label className="block"><TerrainHelp content="Terrain name changes the saved label, not the Canvas geometry. Save Changes retains it."><span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Terrain name</span></TerrainHelp><Input value={name} maxLength={255} onChange={event => setName(event.target.value)} /></label>
        </section>
        <TerrainEditorPanel open={editorPanels.heightMap} onOpenChange={open => setEditorPanels(current => ({ ...current, heightMap: open }))} disabled={busy} label="2D height map" title="2D height map" help="Inspect elevations across the footprint. The map shows relative heights. Level Colors below use the current Terrain settings.">
          {editorPanels.heightMap && <TerrainSummary
            surface={summarySurface}
            label={hasChanges ? 'Draft' : 'Saved'}
            editor={{
              id: recordId ?? null,
              revision,
              map: {
                definition: previewBase.definition,
                straightGrade: gradePreview,
              },
            }}
          />}
        </TerrainEditorPanel>
        {straight && <fieldset disabled={busy} aria-label="Straight grade" className="admin-editor-panel min-w-0 space-y-1.5 rounded-lg border px-2 py-2">
          <StraightGradeControls
            key={`${preview.definition.widthM}:${preview.definition.lengthM}`}
            surface={preview.definition}
            disabled={busy}
            run={gradeRun}
            draft={gradeDraft}
            onChange={updateGradeDraft}
            cornerCount={outline?.length}
            followPerimeter={followPerimeter === true}
            onPerimeterChange={follow => {
              setFollowPerimeter(follow);
              setShowGrade(true);
            }}
            onShape={() => setEditingShape(true)}
            squareEnds={squareEnds}
            onSquareEndsChange={enabled => {
              if (outline) {
                setOutline(undefined);
                setGradeDraft(current => ({
                  ...current,
                  width: String(Number(Number(current.width).toFixed(4))),
                }));
              }
              setSquareEnds(enabled);
              setShowGrade(true);
            }}
            radiusM={grade?.radiusM}
            riseM={brushSettingsError ? undefined : Number(pathEndHeight) - Number(pathStartHeight)}
            showArea={showGrade}
            onShowArea={setShowGrade}
          />
          <div className="grid grid-cols-2 gap-x-2">{elevationFields}</div>
          {missesTerrain && <p role="alert" className="text-destructive">Move part of the grade onto the Terrain or increase its width.</p>}
          {drawingActions}
        </fieldset>}
        {brushMode !== 'inspect' && !straight && <section aria-label="Terrain brush" className="admin-editor-panel grid grid-cols-2 gap-2 rounded-lg border px-2 py-1">
          <label className="block">
            <TerrainHelp content="Sets the radius for the next brush stroke or drawing update. Existing grades stay unchanged.">
              <span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Brush radius (m)</span>
            </TerrainHelp>
            <Input type="number" min="0.01" max="1000" step="0.01" disabled={busy} value={brushRadius} onChange={event => setBrushRadius(event.target.value)} />
          </label>
          {(brushMode === 'raise' || brushMode === 'lower') && <label className="block">
            <TerrainHelp content="Sets how far the next click raises or lowers the surface.">
              <span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Height per click (m)</span>
            </TerrainHelp>
            <Input type="number" min="0.01" max="100" step="0.01" disabled={busy} value={brushStrength} onChange={event => setBrushStrength(event.target.value)} />
          </label>}
        </section>}
        {brushSettingsError && <p role="alert" className="text-destructive">{brushSettingsError}</p>}
        <TerrainEditorPanel open={editorPanels.display} onOpenChange={open => setEditorPanels(current => ({ ...current, display: open }))} disabled={busy} label="Surface detail and display" title="Surface detail and display" help={terrainStyleHelp}>
          <TerrainStyleControls collection={collection} onPendingChange={setStylePending} definition={definition} disabled={busy || loading} onChange={commitDefinition} />
        </TerrainEditorPanel>
        <TerrainEditorPanel open={editorPanels.colors} onOpenChange={open => setEditorPanels(current => ({ ...current, colors: open }))} disabled={busy} label="Terrain colors and thresholds" title="Colors and thresholds" help="Optional elevation bands are saved with this Terrain revision. Existing Project placements keep their selected revision until explicitly updated.">
          <TerrainColors
            collection={collection}
            surfaceColor={definition.appearance.color}
            onSurfaceChange={color => commitDefinition({
              ...definition,
              appearance: {
                ...definition.appearance,
                color,
              },
            })}
            minimum={preview.minimum}
            maximum={preview.maximum}
            display={definition.appearance.style?.display}
            settings={palette}
            retainedSettings={history.present.palette}
            disabled={busy || loading}
            onPendingChange={setColorsPending}
            onChange={elevationColors => {
              const { elevationColors: previous, ...appearance } = definition.appearance;
              commitDefinition({
                ...definition,
                appearance: {
                  ...appearance,
                  ...(elevationColors ? { elevationColors } : {}),
                },
              });
            }}
          />
        </TerrainEditorPanel>
        <TerrainEditorPanel open={editorPanels.drawings} onOpenChange={open => setEditorPanels(current => ({ ...current, drawings: open }))} disabled={busy} label="Terrain drawings" title="Terrain drawings" help={<>Filled plateaus close the freeform outline and use Start elevation throughout the interior. Drag on the Terrain to draw. Drag a saved path's point handles to reshape it. Equal start/end elevations make a plateau; different elevations make a slope. Straight uses a graded width and a blend on each side. Brush radius controls Freeform width. Draw paths or plateaus, then Apply elevation. The selected tool controls the available settings. Terrain dimensions are {formatTerrainMeasurement(preview.definition.widthM * (site?.scale ?? 1))} by {formatTerrainMeasurement(preview.definition.lengthM * (site?.scale ?? 1))} m. The base grid has {definition.columns} columns and {definition.rows} rows. Shaping operations {definition.appearance.authoring?.operations.length ?? 0}/{maxTerrainOperations}. Select a drawing to adjust its settings.</>}>
          {brushMode === 'freeform' && <>
            <div className="grid grid-cols-2 gap-x-2 gap-y-1">
              {elevationFields}
              <label className="block"><TerrainHelp content={'Edge feather: changes the edge transition when you Apply elevation; existing drawings stay unchanged until updated.'}><span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Edge feather (%)</span></TerrainHelp><Input type="number" min="0" max="100" step="5" value={brushFeather} onChange={event => setBrushFeather(event.target.value)} /></label>
            </div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={fillArea} onChange={event => setFillArea(event.target.checked)} /><TerrainHelp content="Fill enclosed area: requires a closed Freeform drawing and Apply elevation. End elevation is unused for a filled plateau."><span tabIndex={0} className="cursor-help rounded-sm focus-visible:outline focus-visible:outline-1">Fill enclosed area as a plateau</span></TerrainHelp></label>
            {drawingActions}
          </>}

          {(definition.appearance.authoring?.operations.filter(operation => operation.type === 'path') ?? []).map(operation => {
            if (operation.type !== 'path') return null;
            const drawing = operation.drawing;
            return <div key={drawing.id} className="flex flex-wrap items-center gap-1 rounded border p-1">
              <Button type="button" size="xs" variant={selectedDrawingId === drawing.id ? 'secondary' : 'ghost'} onClick={() => selectDrawing(drawing)}>{drawing.fillArea ? 'Plateau' : drawing.outline ? 'Shape' : drawing.mode === 'straight' ? 'Straight' : 'Freeform'} · {drawing.startHeightM}–{drawing.endHeightM} m</Button>
              <Button type="button" size="xs" variant="outline" onClick={() => changeDrawing(drawing.id, 'hide')}>{drawing.hidden ? 'Show' : 'Hide'}</Button>
              <Button type="button" size="xs" variant="outline" onClick={() => changeDrawing(drawing.id, 'delete')}>Delete</Button>
            </div>;
          })}
          {!definition.appearance.authoring?.operations.some(operation => operation.type === 'path') && <p className="text-muted-foreground">No drawings</p>}
        </TerrainEditorPanel>

      </div>
    </div>}

  </main>;
}
