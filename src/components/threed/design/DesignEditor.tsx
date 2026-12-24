'use client';
import { DesignModelProperties, type DesignModelSelection, type SaveDesignModel } from './DesignModelProperties';
import type { ThreeDGroup } from '@/libraries/services/threed/design/groups';
import type { ModelPlanImage } from '@/libraries/services/threed/models/model-plan-image';
import type { ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';
import { ProjectMeasurementUnits } from '@/components/project/ProjectMeasurementUnits';
import { DesignNameInput } from './DesignNameInput';
import { DesignFaceFinishes } from './DesignFaceFinishes';
import { DesignColorPicker } from './DesignColorPicker';

import { DEFAULT_DECK_POST_HEIGHT } from '@/libraries/services/threed/design/document';
import { Fragment, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState, type SetStateAction } from 'react';
import { createPortal } from 'react-dom';
import dynamic from 'next/dynamic';
import { Activity, ChevronDown, ChevronRight, Copy, Eye, Settings2, SlidersHorizontal, Building2, Scissors, SquareDashed, BoxSelect, House, DoorOpen, Download, Group, Layers, LockKeyhole, MousePointer2, Move, PanelsTopLeft, Pentagon, PencilRuler, Plus, Redo2, Trash2, Undo2, Upload, Loader2, Fence, BrickWall, Footprints } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { DetailsSectionScope, PersistentDetails } from '@/components/map/details/PersistentDetails';
import { defaultDesignWorkspace, reconcileDesignLevels, type ProjectDesignWorkspaceState } from '@/libraries/services/threed/design/workspace-state';
import { DesignImportDialog } from './DesignImportDialog';
import { DesignMoveToLevelDialog, type DesignHostedOpeningMove } from './DesignMoveToLevelDialog';
import { DesignDuplicateLevelDialog } from './DesignDuplicateLevelDialog';
import { DesignAction } from './DesignAction';
import { DesignFieldHelp } from './DesignFieldHelp';
import { DesignDetailsCard } from './DesignDetailsCard';
import { DesignPropertiesHost } from './DesignWorkspace';
import { OpeningElevation } from './OpeningElevation';
import { wallElevationDirection, type WallElevationCamera } from '@/libraries/services/threed/design/wall-elevation-direction';
import { defaultOpeningSnapMetres } from '@/libraries/services/threed/design/opening-elevation-grid';
import type { MeasurementUnits } from '@/libraries/services/project/measurement-units';
import type { RuntimeMarker } from '@/libraries/types/map';
import { DesignPlan, type DesignTool } from './DesignPlan';
import { commitDesign, redoDesign, undoDesign, type DesignHistory } from '@/libraries/services/threed/design/history';
import { architectureIsDirty, duplicateDesignLevel, importProjectArchitecture, projectArchitectureDraft, reconcileArchitectureSelection, type ProjectArchitectureDraft } from '@/libraries/services/threed/design/project-architecture';
import { designOpeningMoveOptions, editObject, moveDesignOpeningToLevel, moveDesignSelectionToLevel, objectProperties, setStairOutline, setStairPosition, type DesignOpeningPlacement, type ObjectEdit } from '@/libraries/services/threed/design/object-properties';
import { wallFaceLabels, changesLockedLevels, stairLayout, defaultSurfaceFinish, designSurfaceFinishes, floorSurfaceLabel, planObjectColor, doorIsHinged, doorIsOpen, doorOperations, type DoorHingeSide, type DoorOperation, distance, entityLevelId, formatLength, INCH, moveLevel, moveNodes, parseDesign, removeEntity, removeLevel, signedArea, validateDesign, type DesignAppearance, type DesignDocument, type DesignLevel, type DesignRoof, type DesignRoofOpening } from '@/libraries/services/threed/design/document';
const Preview = dynamic(() => import('./DesignPreview').then(module => module.DesignPreview), { ssr: false, loading: () => <div className="h-full min-h-0 rounded border p-4 text-xs">Loading Live 3D…</div> });

function Dimension({ units, label, value, onChange, positive = true }: { units: 'imperial' | 'metric'; label: string; value: number; onChange: (value: number) => void; positive?: boolean }) {
  const factor = units === 'metric' ? 0.01 : INCH;
  const suffix = units === 'metric' ? 'cm' : 'in';
  const [text, setText] = useState(String(Number((value / factor).toFixed(4))));
  useEffect(() => { setText(String(Number((value / factor).toFixed(4)))); }, [value, factor]);
  return <label className="block space-y-1 text-xs"><span>{label} ({suffix})</span><Input type="number" aria-label={`${label} (${suffix})`} className="h-8" step=".25" min={positive ? INCH / factor : undefined} value={text}
    onChange={event => { setText(event.target.value); const number = Number(event.target.value); if (event.target.value.trim() && Number.isFinite(number) && (!positive || number * factor >= INCH)) onChange(number * factor); }}
    onBlur={() => setText(String(Number((value / factor).toFixed(4))))} /></label>;
}

function MoveLevelForm({ units, disabled, onMove }: {
  units: 'imperial' | 'metric';
  disabled: boolean;
  onMove: (offset: { x: number; y: number; z: number }) => void;
}) {
  const [error, setError] = useState('');
  const factor = units === 'metric' ? .01 : INCH;
  const suffix = units === 'metric' ? 'cm' : 'in';
  return <form aria-label="Move Level" onSubmit={event => {
    event.preventDefault();
    if (disabled) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    try {
      onMove({
        x: Number(fields.get('x')) * factor,
        y: Number(fields.get('y')) * factor,
        z: Number(fields.get('z')) * factor,
      });
      form.reset();
      setError('');
    } catch (failure) { setError((failure as Error).message); }
  }}>
    <fieldset disabled={disabled} className="min-w-0 space-y-2 rounded-md border border-border px-2 pb-2">
      <legend className="px-1 text-xs font-semibold">Move Level</legend>
      <p className="text-xs text-muted-foreground">Offsets from the current position.</p>
      <div className="grid grid-cols-3 gap-1">
        {(['x', 'y', 'z'] as const).map(axis => <label key={axis} className="block space-y-1 text-xs">
          <span>{axis.toUpperCase()} ({suffix})</span>
          <Input type="number" name={axis} aria-label={`${axis.toUpperCase()} offset (${suffix})`} step="any" defaultValue="0" className="h-8 px-1.5" />
        </label>)}
      </div>
      <Button type="submit" size="sm" variant="outline"><Move aria-hidden="true" className="size-3.5" />Apply Move</Button>
      {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
    </fieldset>
  </form>;
}

function Scalar({ label, value, onChange, max }: { label: string; value: number; onChange: (value: number) => void; max: number }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return <label className="block space-y-1 text-xs">{label}<Input type="number" aria-label={label} min={0} max={max} step=".25" value={text} onChange={event => { setText(event.target.value); if (event.target.value.trim() && Number.isFinite(Number(event.target.value))) onChange(Number(event.target.value)); }} onBlur={() => setText(String(value))} /></label>;
}

export interface DesignEditorProps {
  paletteUserId?: string;
  selectedModel?: DesignModelSelection | null;
  onSaveModel?: SaveDesignModel;
  modelBusy?: boolean;
  modelImages?: ModelPlanImage[];
  characters?: readonly RuntimeMarker[];
  selectedCharacterId?: string | null;
  terrain?: ProjectTerrainSurface | null;
  selectedModelId?: string | null;
  metersPerSceneUnit?: number;
  onModelSelect?: (id: string) => void;
  frameRequest?: { id: string; sequence: number } | null;
  toolbarHost?: HTMLDivElement | null;
  historyHost?: HTMLDivElement | null;
  onActionsBusyChange?: (busy: boolean) => void;
  active?: boolean;
  canSave?: boolean;
  detailsCard?: {
    faceRequest?: { side?: 'front' | 'back' };
    host: HTMLElement;
    leftOffsetRem: number;
    onClose: () => void;
  };
  scene?: {
    projectId: number; projectName: string; draft: ProjectArchitectureDraft;
    onChange: (update: (draft: ProjectArchitectureDraft) => ProjectArchitectureDraft) => void;
    onSelect?: (selected: string | null) => void;
    onOpenDetailsCard?: (id: string) => void;
    getElevationCamera?: () => WallElevationCamera | undefined;
    onEditInPlan?: () => void;
    placedModelIds?: string[];
    onMoveModels?: (ids: string[], dx: number, dz: number) => void;
    onSave: () => Promise<void>; saving: boolean;
    onPreview: (document: DesignDocument | null) => void;
    onVisibility: (levelId: string | string[] | undefined, showRoofs: boolean) => void;
    error?: string;
  };
}
type ModelMove = { ids: string[]; dx: number; dz: number };
interface LevelMoveRequest {
  document: DesignDocument;
  ids: ReadonlySet<string>;
  sourceLevelIds: ReadonlySet<string>;
  count: number;
  keepBox: boolean;
  newLevel?: DesignLevel;
  openingMove?: DesignHostedOpeningMove;
}
const groupsByHistoryStep = new WeakMap<DesignDocument, { before: ThreeDGroup[]; after: ThreeDGroup[] }>();
const moveByHistoryStep = new WeakMap<DesignDocument, ModelMove>();
const noLockedLevels: string[] = [];
const levelCopyByHistoryStep = new WeakMap<DesignDocument, { previousId: string; copyId: string }>();

export function DesignEditor({ paletteUserId, selectedModel, onSaveModel, modelBusy = false, selectedModelId, modelImages, characters, selectedCharacterId, terrain, metersPerSceneUnit, onModelSelect, frameRequest, active = true, canSave = true, detailsCard, scene, onActionsBusyChange }: DesignEditorProps = {}) {
  const controlsHost = useRef<HTMLDivElement>(null);
  const propertiesHost = useContext(DesignPropertiesHost);
  const [propertiesExpanded, setPropertiesExpanded] = useState(true);
  const [localDraft, setLocalDraft] = useState(() => projectArchitectureDraft());
  const draft = scene?.draft ?? localDraft, history = draft.history;
  const owner = useRef(scene); owner.current = scene;
  const updateDraft = useCallback((update: (draft: ProjectArchitectureDraft) => ProjectArchitectureDraft) => {
    if (owner.current) owner.current.onChange(update);
    else setLocalDraft(current => reconcileArchitectureSelection(update(current)));
  }, []);
  const setHistory = useCallback((update: SetStateAction<DesignHistory>) => updateDraft(draft => ({ ...draft, history: typeof update === 'function' ? update(draft.history) : update })), [updateDraft]);
  const selected = draft.selected;
  const setSelected = useCallback((selected: string | null) => {
    if (owner.current?.onSelect) {
      owner.current.onSelect(selected);
      return;
    }
    updateDraft(draft => ({
      ...draft,
      selected,
      workspace: {
        ...(draft.workspace ?? defaultDesignWorkspace()),
        selectedEntityId: selected,
      },
    }));
  }, [updateDraft]);
  const saving = scene?.saving ?? false, loading = false;
  const [preview, setPreview] = useState<DesignDocument | null>(null);
  const [readOnlyLabels, setReadOnlyLabels] = useState(draft.workspace?.showObjectLabels ?? true);
  const [readOnlyMeasurements, setReadOnlyMeasurements] = useState(draft.workspace?.showMeasurements ?? false);
  const [tool, setTool] = useState<DesignTool>('select'), [cancelToken, setCancelToken] = useState(0);
  const workspace = useMemo(
    () => reconcileDesignLevels(draft.workspace ?? defaultDesignWorkspace(), history.present.levels),
    [draft.workspace, history.present.levels],
  );
  const changeWorkspace = useCallback((patch: Partial<ProjectDesignWorkspaceState>) => updateDraft(draft => ({ ...draft, workspace: { ...(draft.workspace ?? defaultDesignWorkspace()), ...patch } })), [updateDraft]);
  useEffect(() => {
    if (selectedModel && scene) updateDraft(current => {
      const state = current.workspace ?? defaultDesignWorkspace();
      return { ...current, workspace: { ...state, sections: { ...state.sections, [`threed:details:v1:design:${scene.projectId}:selected-properties`]: true } } };
    });
  }, [selectedModel?.id, scene?.projectId, updateDraft]);
  const lockedLevelIds = workspace.lockedLevelIds ?? noLockedLevels;
  const units = workspace.measurementUnits ?? 'imperial';
  const displayLength = (value: number) => units === 'metric' ? `${Number(value.toFixed(4))} m` : formatLength(value);
  const gridSnap = workspace.gridSnap, showRoofs = workspace.showRoofs, levelChoice = workspace.levelId, showAllLevels = workspace.showAllLevels;
  const [showOpeningGrid, setShowOpeningGrid] = useState(true);
  const [openingDirection, setOpeningDirection] = useState<1 | -1>(1);
  const [openingSnaps, setOpeningSnaps] = useState<Partial<Record<MeasurementUnits, number>>>({});
  const openingSnap = openingSnaps[units] ?? (gridSnap ? defaultOpeningSnapMetres : 0);
  const setGridSnap = (gridSnap: boolean) => changeWorkspace({ gridSnap });
  const setShowRoofs = (showRoofs: boolean) => changeWorkspace({ showRoofs });
  const setLevelChoice = useCallback((levelId: string) => {
    updateDraft(current => {
      const state = current.workspace ?? defaultDesignWorkspace();
      const visible = state.visibleLevelIds;
      return {
        ...current,
        workspace: {
          ...state,
          levelId,
          ...(visible && !visible.includes(levelId) ? { visibleLevelIds: [...visible, levelId] } : {}),
        },
      };
    });
  }, [updateDraft]);


  const [message, setMessage] = useState('Ready to draw.'), [error, setError] = useState('');
  const [importing, setImporting] = useState(false);
  const [levelMoveRequest, setLevelMoveRequest] = useState<LevelMoveRequest | null>(null);
  const [copyingLevel, setCopyingLevel] = useState(false);
  const [movedLevelSelection, setMovedLevelSelection] = useState<ReadonlySet<string>>();
  const [groupSelectionRequest, setGroupSelectionRequest] = useState<ThreeDGroup>();
  useEffect(() => {
    setCopyingLevel(false);
    setLevelMoveRequest(null);
    setMovedLevelSelection(undefined);
    setGroupSelectionRequest(undefined);
  }, [scene?.projectId, active]);
  useEffect(() => { onActionsBusyChange?.(importing || loading || !canSave); }, [importing, loading, canSave, onActionsBusyChange]);

  const importingRef = useRef(importing); importingRef.current = importing;
  useEffect(() => {
    const transition = (event: Event) => { if (importingRef.current || owner.current?.saving) event.preventDefault(); };
    window.addEventListener('threed:design:transition', transition);
    return () => window.removeEventListener('threed:design:transition', transition);
  }, []);
  const doc = history.present, displayed = preview ?? doc, dirty = architectureIsDirty(draft);
  const visibleLevelIds = workspace.visibleLevelIds ?? (showAllLevels ? doc.levels.map(level => level.id) : [levelChoice]);
  const activeLevelId = visibleLevelIds.includes(levelChoice) && !lockedLevelIds.includes(levelChoice) ? levelChoice : visibleLevelIds.find(id => !lockedLevelIds.includes(id)) ?? '';
  function toggleLock(id: string) {
    if (!canSave || importing || saving) return;
    cancel();
    setSelected(null);
    setLevelMoveRequest(null);
    setTool('select');
    changeWorkspace({
      visibleLevelIds,
      lockedLevelIds: lockedLevelIds.includes(id) ? lockedLevelIds.filter(item => item !== id) : [...lockedLevelIds, id],
    });
  }
  const toggleLevel = (id: string) => {
    cancel();
    const hiding = visibleLevelIds.includes(id);
    if (hiding && id === activeLevelId) setSelected(null);
    changeWorkspace({ visibleLevelIds: hiding ? visibleLevelIds.filter(level => level !== id) : [...visibleLevelIds, id] });
  };
  const level = doc.levels.find(level => level.id === activeLevelId);
  useEffect(() => {
    const selectedLevel = selected ? entityLevelId(doc, selected) : undefined;
    if (selectedLevel && lockedLevelIds.includes(selectedLevel)) { setSelected(null); return; }
    if (active && selectedLevel && selectedLevel !== activeLevelId) {
      setLevelChoice(selectedLevel); setCancelToken(value => value + 1); setPreview(null); setTool('select');
    }
  }, [active, selected, doc, activeLevelId, setLevelChoice, lockedLevelIds, setSelected]);
  useEffect(() => {
    if (active && selected) controlsHost.current?.scrollTo({ left: 0, top: 0 });
  }, [active, selected]);
  const dirtyRef = useRef(dirty); dirtyRef.current = dirty;
  useEffect(() => { scene?.onPreview(preview); }, [preview, scene?.onPreview]);
  useEffect(() => { scene?.onVisibility(active ? workspace.visibleLevelIds ?? (showAllLevels ? undefined : activeLevelId) : undefined, !active || showRoofs); }, [active, activeLevelId, workspace.visibleLevelIds, showAllLevels, showRoofs, scene?.onVisibility]);
  useEffect(() => { if (!active) { setCancelToken(value => value + 1); setPreview(null); } }, [active]);
  useEffect(() => {
    const unload = (event: BeforeUnloadEvent) => { if (dirtyRef.current || owner.current?.saving) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', unload); return () => window.removeEventListener('beforeunload', unload);
  }, []);
  const previewUpdate = useCallback((value: DesignDocument | null) => setPreview(value && changesLockedLevels(doc, value, lockedLevelIds) ? null : value), [doc, lockedLevelIds]);
  const commit = useCallback((value: DesignDocument) => {
    if (changesLockedLevels(doc, value, lockedLevelIds)) { setPreview(null); setError("Unlock the Level before editing its objects."); return false; }
    try { const valid = validateDesign(value); setHistory(state => commitDesign(state, valid)); setPreview(null); setError(''); }
    catch (error) { setError((error as Error).message); return false; }
  }, [setHistory, doc, lockedLevelIds]);
  const select = useCallback((id: string | null) => {
    const nextLevel = id ? entityLevelId(doc, id) : undefined;
    if (nextLevel && lockedLevelIds.includes(nextLevel)) return;
    if (nextLevel && nextLevel !== activeLevelId) {
      setLevelChoice(nextLevel);
      setCancelToken(value => value + 1);
      setPreview(null);
      setTool('select');
    }
    setSelected(nextLevel ? id : null);
  }, [doc, activeLevelId, setSelected, setLevelChoice, lockedLevelIds]);
  const cancel = useCallback(() => { setCancelToken(value => value + 1); setPreview(null); setMessage('Draft cancelled. Completed design geometry is retained.'); }, []);
  function chooseLevel(id: string) {
    if (lockedLevelIds.includes(id)) return;
    const visible = visibleLevelIds.includes(id);
    if (id === activeLevelId && visible) return;
    cancel();
    changeWorkspace({
      levelId: id,
      visibleLevelIds: visible ? visibleLevelIds : [...visibleLevelIds, id],
    });
    setSelected(null);
    setTool('select');
    setMessage('Editing this visible level. Other level visibility is retained.');
  }
  function nextLevel(elevation = Math.min(100, Math.max(...doc.levels.map(level => level.elevation)) + 108 * INCH)): DesignLevel {
    let number = 2; while (doc.levels.some(level => level.name.toLowerCase() === `level ${number}`)) number++;
    return { id: crypto.randomUUID(), name: `Level ${number}`, elevation };
  }
  function addLevel() {
    const next = nextLevel();
    cancel(); commit({ ...doc, levels: [...doc.levels, next] }); changeWorkspace({ levelId: next.id, visibleLevelIds: [...visibleLevelIds, next.id] }); setSelected(null); setTool('select'); setMessage('Empty level added. Set its elevation, then draw walls and floors. Other levels are retained.');
  }
  function copyLevel(sourceId: string, name: string, elevation: number) {
    if (!active || !canSave || saving || importing) throw new Error('Level duplication is unavailable.');
    const next = duplicateDesignLevel(doc, sourceId, { name, elevation }, () => crypto.randomUUID());
    const copy = next.levels[next.levels.length - 1];
    const nextHistory = commitDesign(history, next);
    levelCopyByHistoryStep.set(nextHistory.present, { previousId: levelChoice, copyId: copy.id });
    updateDraft(current => {
      const state = current.workspace ?? defaultDesignWorkspace();
      return {
        ...current,
        history: nextHistory,
        selected: null,
        workspace: {
          ...state,
          levelId: copy.id,
          selectedEntityId: null,
          ...(state.visibleLevelIds || !state.showAllLevels ? { visibleLevelIds: [...visibleLevelIds, copy.id] } : {}),
        },
      };
    });
    cancel();
    setTool('select');
    setError('');
    setMessage(`Created ${copy.name}. Save Project to keep the new Level.`);
  }
  function deleteLevel() {
    if (!level) return;
    const occupied = doc.walls.some(wall => wall.levelId === activeLevelId) || doc.floors.some(floor => floor.levelId === activeLevelId) || doc.roofs.some(roof => roof.levelId === activeLevelId) || doc.stairs?.some(stair => stair.levelId === activeLevelId);
    if (occupied && !window.confirm(`Delete ${level.name} and all its Design objects? Undo can restore them.`)) return;
    cancel(); commit(removeLevel(doc, activeLevelId)); changeWorkspace({ levelId: doc.levels.find(other => other.id !== activeLevelId)!.id, visibleLevelIds: visibleLevelIds.filter(id => id !== activeLevelId) }); setSelected(null); setTool('select'); setMessage('Level removed. Undo restores the level and its geometry together.');
  }
  const canMoveToLevel = active && canSave && !importing && !saving;
  function requestLevelMove(ids: ReadonlySet<string>, keepBox: boolean) {
    if (!canMoveToLevel) return;
    const singleId = ids.size === 1 ? ids.values().next().value : undefined;
    const hosted = singleId ? designOpeningMoveOptions(doc, singleId) : undefined;
    if (hosted) {
      setLevelMoveRequest({
        document: doc,
        ids: new Set(ids),
        sourceLevelIds: new Set([hosted.sourceLevelId]),
        count: 1,
        keepBox,
        openingMove: {
          id: hosted.id,
          label: hosted.label,
          hostType: hosted.hostType,
          hosts: hosted.hosts.map(host => ({
            id: host.id,
            levelId: host.levelId,
            label: `${host.name} · X ${displayLength(host.origin.x)}, Z ${displayLength(host.origin.z)}`,
            along: host.along,
            ...('across' in host ? { across: host.across } : {}),
          })),
        },
      });
      return;
    }
    if (doc.openings.some(opening => ids.has(opening.id) && !ids.has(opening.wallId))
      || doc.roofOpenings.some(opening => ids.has(opening.id) && !ids.has(opening.roofId))) {
      setMessage('Select the host Wall or Roof to move its opening to another Level.');
      return;
    }
    const objects = [...doc.walls, ...doc.floors, ...doc.roofs, ...(doc.stairs ?? [])].filter(object => ids.has(object.id));
    if (!objects.length) return;
    const sourceLevelIds = new Set(objects.map(object => object.levelId));
    const source = doc.levels.find(item => item.id === (sourceLevelIds.has(activeLevelId) ? activeLevelId : objects[0].levelId));
    setLevelMoveRequest({
      document: doc,
      ids: new Set(ids),
      sourceLevelIds,
      count: objects.length,
      keepBox,
      newLevel: nextLevel(source?.elevation),
    });
  }
  function applyLevelMove(destination: string | DesignLevel, target?: DesignOpeningPlacement) {
    const request = levelMoveRequest;
    if (!request || !canMoveToLevel || request.document !== doc) throw new Error('The Design changed. Reopen Move to Level to try again.');
    const levelId = typeof destination === 'string' ? destination : destination.id;
    if (request.openingMove && (!target || typeof destination !== 'string')) throw new Error(`Choose a destination ${request.openingMove.hostType}.`);
    const next = request.openingMove && target
      ? moveDesignOpeningToLevel(doc, request.openingMove.id, levelId, target)
      : moveDesignSelectionToLevel(doc, request.ids, destination, () => crypto.randomUUID());
    if (changesLockedLevels(doc, next, lockedLevelIds)) throw new Error("Unlock the Level before moving its objects.");
    if (next === doc) return;
    const primary = request.keepBox ? null : request.openingMove?.id ?? (selected && request.ids.has(selected) ? selected : null);
    cancel();
    updateDraft(current => {
      const state = current.workspace ?? defaultDesignWorkspace();
      return {
        ...current,
        history: commitDesign(current.history, next),
        selected: primary,
        workspace: {
          ...state,
          levelId,
          selectedEntityId: primary,
          ...(state.visibleLevelIds || !state.showAllLevels ? { visibleLevelIds: [...new Set([...visibleLevelIds, levelId])] } : {}),
        },
      };
    });
    setMovedLevelSelection(request.keepBox ? request.ids : undefined);
    setTool(request.keepBox ? 'objects' : 'select');
    setError('');
    setMessage(`Moved to ${next.levels.find(level => level.id === levelId)!.name}.`);
  }
  const [selectAllRequest, setSelectAllRequest] = useState(0);
  function selectAllObjects() {
    cancel();
    setSelected(null);
    setTool('objects');
    setSelectAllRequest(n => n + 1);
    setMessage('All Design objects and placed Models selected. Drag a highlighted member to move the selection.');
  }
  function selectGroup(id: string) {
    const group = draft.groups?.find(item => item.id === id);
    if (!group) return;
    cancel();
    setSelected(null);
    setTool('objects');
    setGroupSelectionRequest({ ...group });
    setMessage(`Selected ThreeD Group “${group.name}”. Drag the yellow handle to move it.`);
  }
  function commitMixedMove(document: DesignDocument, ids: string[], dx: number, dz: number) {
    if (!scene?.onMoveModels) throw new Error('Model movement is unavailable.');
    if (changesLockedLevels(doc, document, lockedLevelIds)) throw new Error("Unlock the Level before moving its objects.");
    const present = validateDesign(document);
    scene.onMoveModels(ids, dx, dz);
    moveByHistoryStep.set(present, { ids, dx, dz });
    setHistory(state => ({ past: [...state.past, state.present].slice(-100), present, future: [] }));
  }
  function changeGroups(groups: ThreeDGroup[]) {
    updateDraft(current => {
      const present = { ...current.history.present };
      groupsByHistoryStep.set(present, { before: current.groups ?? [], after: groups });
      return {
        ...current,
        groups,
        history: { past: [...current.history.past, current.history.present].slice(-100), present, future: [] },
      };
    });
  }
  function stepHistory(redo: boolean, keepSelection = false) {
    const step = redo ? history.future[0] : history.present;
    if (!(redo ? history.future.length : history.past.length)) return;
    if (changesLockedLevels(doc, redo ? history.future[0] : history.past[history.past.length - 1], lockedLevelIds)) { setMessage("Unlock the Level before changing its history."); return; }
    const movement = moveByHistoryStep.get(step);
    try {
      if (movement) scene?.onMoveModels?.(movement.ids, redo ? movement.dx : -movement.dx, redo ? movement.dz : -movement.dz);
      const groups = groupsByHistoryStep.get(step);
      const copy = levelCopyByHistoryStep.get(step);
      updateDraft(current => ({
        ...current,
        ...(groups ? { groups: redo ? groups.after : groups.before } : {}),
        ...(copy && current.workspace ? { workspace: {
          ...current.workspace,
          levelId: redo ? copy.copyId : copy.previousId,
          ...(redo && current.workspace.visibleLevelIds ? { visibleLevelIds: [...new Set([...current.workspace.visibleLevelIds, copy.copyId])] } : {}),
        } } : {}),
        history: redo ? redoDesign(current.history) : undoDesign(current.history),
      }));
      if (!keepSelection) setSelected(null);
    } catch (error) { setMessage((error as Error).message); }
  }
  function remove() {
    if (!selected) return;
    cancel(); commit(removeEntity(doc, selected)); setSelected(null);
  }
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (!active || !canSave || importing || loading || levelMoveRequest || copyingLevel) return;
      if ((event.target as Element)?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && (event.target as Element)?.closest?.('[aria-label="Design plan canvas"]')) {
        event.preventDefault();
        selectAllObjects();
        return;
      }
      if (event.key === 'Escape') { event.preventDefault(); cancel(); if (tool === 'objects' || tool === 'wall-cutout' || tool === 'door' || tool === 'window' || tool === 'cutout' || tool === 'skylight') setTool('select'); return; }
      if ((event.ctrlKey || event.metaKey) && (event.key.toLowerCase() === 'z' || event.key.toLowerCase() === 'y')) { event.preventDefault(); cancel(); stepHistory(event.shiftKey || event.key.toLowerCase() === 'y'); }
      else if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); remove(); }
    };
    window.addEventListener('keydown', keyboard); return () => window.removeEventListener('keydown', keyboard);
  });
  const wall = displayed.walls.find(wall => wall.id === selected), floor = displayed.floors.find(floor => floor.id === selected), opening = displayed.openings.find(o => o.id === selected);
  const editableOpening = opening && opening.kind !== 'wall-cutout' ? doc.openings.find(item => item.id === opening.id) : undefined;
  const openingHost = editableOpening && doc.walls.find(item => item.id === editableOpening.wallId);
  const roof = displayed.roofs.find(roof => roof.id === selected);
  const roofOpening = displayed.roofOpenings.find(opening => opening.id === selected);
  const stair = displayed.stairs?.find(item => item.id === selected);
  const flight = stair && stairLayout(stair);
  const stairStart = stair && displayed.nodes.find(node => node.id === stair.anchor);
  const collection = stair ? 'stairs' : wall ? 'walls' : floor ? 'floors' : roof ? 'roofs' : opening ? 'openings' : 'roofOpenings';
  const keys = wall ? [wall.start, wall.end] : floor?.vertices ?? roof?.vertices ?? [];
  const [textures, setTextures] = useState<{ filePath: string; textureName: string }[]>([]);
  const [textureMessage, setTextureMessage] = useState('');
  async function loadTextures() {
    try {
      const response = await fetch('/api/threed/model-textures');
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      setTextures(data);
      setTextureMessage(data.length ? '' : 'No saved Textures.');
    } catch { setTextureMessage('Textures could not be loaded. Choose again to retry.'); }
  }
  function changeAppearance(appearance?: DesignAppearance) {
    if (!namedObject || !canSave || importing) return;
    commit({ ...doc,
      version: appearance?.front || appearance?.back ? 20 : doc.version >= 11 ? doc.version : 11,
      ...(appearance?.front || appearance?.back ? { stairs: doc.stairs ?? [] } : {}),
      [collection]: (doc[collection] ?? []).map(item => {
      if (item.id !== namedObject.id) return item;
      const { appearance: previous, ...geometry } = item;
      return appearance ? { ...geometry, appearance } : geometry;
    }) });
  }
  const namedObject = wall ?? floor ?? roof ?? opening ?? roofOpening ?? stair;
  const finish = namedObject && defaultSurfaceFinish(namedObject);
  const faceLabels = wall && !wall.railing ? wallFaceLabels(doc, wall)
    : roof ? {
      front: 'Outside / roof top',
      back: 'Inside / ceiling',
    } : floor && !floor.surface ? {
      front: 'Floor top',
      back: 'Ceiling below',
    } : null;
  const objectType = stair ? 'Stairs' : wall ? (wall.railing ? 'Railing' : 'Wall') : floor ? floorSurfaceLabel(floor) : roof ? 'Roof'
    : roofOpening ? (roofOpening.kind === 'skylight' ? 'Skylight' : 'Roof Cutout')
    : opening ? (opening.kind === 'wall-cutout' ? 'Wall Cutout' : opening.kind === 'door' ? 'Door' : 'Window') : undefined;
  const showDetailsCard = detailsCard && namedObject && objectType && !selectedModel;
  function updateStair(field: 'startY' | 'endY' | 'stepHeight', value: number) {
    if (!stair || !canSave || importing) return;
    commit({ ...doc, stairs: doc.stairs?.map(item => item.id === stair.id ? { ...item, [field]: value } : item) });
  }
  function positionStair(axis: 'x' | 'z', value: number) {
    if (!stair || !canSave || importing) return;
    try { commit(setStairPosition(doc, stair.id, axis, value)); }
    catch (error) { setError((error as Error).message); }
  }
  const updateWall = (field: 'height' | 'endHeight' | 'thickness' | 'elevation', value: number) => commit({ ...doc, walls: doc.walls.map(entity => entity.id === selected ? { ...entity, [field]: value } : entity) });
  const updateFloor = (field: 'thickness' | 'elevation', value: number) => commit({ ...doc, floors: doc.floors.map(entity => entity.id === selected ? { ...entity, [field]: value } : entity) });
  const updateRoof = <K extends keyof Pick<DesignRoof, 'kind' | 'pitch' | 'direction' | 'thickness' | 'elevation'>>(field: K, value: DesignRoof[K]) => commit({ ...doc, roofs: doc.roofs.map(entity => entity.id === selected ? { ...entity, [field]: value } : entity) });
  const updateRoofOpening = <K extends keyof Pick<DesignRoofOpening, 'kind' | 'along' | 'across' | 'width' | 'length'>>(field: K, value: DesignRoofOpening[K]) => commit({ ...doc, roofOpenings: doc.roofOpenings.map(item => item.id === selected ? { ...item, [field]: value } : item) });
  function setDoorOperation(operation: DoorOperation | '') {
    if (!opening || opening.kind !== 'door') return;
    commit({ ...doc, version: doc.version >= 10 ? doc.version : 10, openings: doc.openings.map(item => {
      if (item.id !== opening.id) return item;
      const { operation: previous, ...door } = item;
      return operation ? { ...door, operation } : door;
    }) });
  }
  function setDoorHingeSide(hingeSide: DoorHingeSide) {
    if (!opening || !doorIsHinged(opening) || !canSave || importing || (opening.hingeSide ?? 'start') === hingeSide) return;
    commit({
      ...doc,
      version: doc.version >= 14 ? doc.version : 14,
      stairs: doc.stairs ?? [],
      openings: doc.openings.map(item => item.id === opening.id ? { ...item, hingeSide } : item),
    });
  }
  const updateOpening = (field: 'offset' | 'width' | 'height' | 'sill', value: number) => commit({ ...doc, openings: doc.openings.map(entity => entity.id === selected ? { ...entity, [field]: value } : entity) });
  const properties = objectProperties(displayed, selected);
  function changeObject(edit: ObjectEdit) {
    if (!selected) return;
    try { commit(editObject(doc, selected, edit)); } catch (error) { setError((error as Error).message); }
  }
  function importFile(incoming: DesignDocument, mode: 'merge' | 'replace') {
    const next = importProjectArchitecture(doc, incoming, mode, () => crypto.randomUUID());
    cancel(); if (commit(next) === false) return; setLevelChoice(next.levels[mode === 'merge' ? doc.levels.length : 0].id); setSelected(null); setTool('select'); setError('');
    setMessage('Architecture imported. Save Project to retain these changes.');
  }
  function exportFile() {
    const text = JSON.stringify(validateDesign(doc), null, 2), url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const anchor = window.document.createElement('a'); anchor.href = url; anchor.download = 'threed-design.json'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 30_000);
    setMessage('Editable JSON backup exported. Project save status is unchanged.');
  }
  const toolGroups = [
      { label: 'Selection and pan', color: 'text-cyan-700 dark:text-cyan-300', tools: [{ key: 'select', title: 'Select', icon: MousePointer2 }, { key: 'objects', title: 'Select Objects', icon: BoxSelect }, { key: 'pan', title: 'Pan', icon: Move }] },
      { label: 'Structures', color: 'text-emerald-700 dark:text-emerald-300', tools: [{ key: 'wall', title: 'Wall', icon: PencilRuler }, { key: 'floor', title: 'Floor', icon: Pentagon }, { key: 'roof', title: 'Roof', icon: House }, { key: 'stairs', title: 'Stairs', icon: Footprints }, { key: 'railing', title: 'Railing', icon: Fence }] },
      {
        label: 'Outdoor surfaces',
        color: 'text-lime-700 dark:text-lime-300',
        tools: [
          {
            key: 'deck',
            title: 'Deck / Decking',
            icon: Fence,
          },
          {
            key: 'patio',
            title: 'Patio / Driveway',
            icon: BrickWall,
          },
        ],
      },
      { label: 'Wall openings', color: 'text-amber-700 dark:text-amber-300', tools: [{ key: 'door', title: 'Door', icon: DoorOpen }, { key: 'window', title: 'Window', icon: PanelsTopLeft }, { key: 'wall-cutout', title: 'Wall Cutout', icon: Scissors }] },
      { label: 'Roof openings', color: 'text-violet-700 dark:text-violet-300', tools: [{ key: 'skylight', title: 'Skylight', icon: SquareDashed }, { key: 'cutout', title: 'Roof Cutout', icon: Scissors }] },
    ] as const;
  const actionGroups = [
    ...toolGroups.map(group => ({ label: group.label, color: group.color, actions: group.tools.map(item => ({ label: item.title, icon: item.icon, active: tool === item.key, disabled: !canSave || importing || loading, run: () => { cancel(); setTool(item.key); if (item.key === 'railing') setMessage('Click the start and end of the Railing on the active Level.'); if (item.key === 'objects') { setSelected(null); setMessage('Click objects to add them or drag a selection box. Drag the yellow handle to move them.'); } if (item.key === 'cutout' || item.key === 'skylight') { setShowRoofs(true); setMessage(item.key === 'cutout' ? 'Draw corners inside one roof, then Finish Cutout.' : 'Choose a host roof to place the skylight.'); } if (item.key === 'wall-cutout') setMessage('Click a wall to draw a cutout on its face, or click a Wall Cutout to edit it.'); if (item.key === 'door' || item.key === 'window') setMessage(`Choose a host wall in the plan to place a ${item.title.toLowerCase()}. Hover to preview; Escape cancels.`); } })) })),
    { label: 'Design history', color: 'text-sky-700 dark:text-sky-300', actions: [
      { label: 'Undo', icon: Undo2, disabled: !canSave || !history.past.length || importing || loading, run: () => { cancel(); stepHistory(false); } },
      { label: 'Redo', icon: Redo2, disabled: !canSave || !history.future.length || importing || loading, run: () => { cancel(); stepHistory(true); } },
    ] },
    { label: 'Design JSON files', color: 'text-teal-700 dark:text-teal-300', actions: [
      { label: 'Import JSON', icon: importing ? Loader2 : Upload, disabled: !canSave || saving || importing || loading, run: () => setImporting(true) },
      { label: 'Export JSON', icon: Download, disabled: importing || loading, run: exportFile },
    ] },
  ];
  const drawingActions = (groupControls?: ReactNode) => <nav aria-label="ThreeD Design Action Tools" className={`flex min-w-0 max-w-full flex-wrap items-center gap-1 ${scene ? "[&_svg]:size-3.5" : ""}`}>
    {actionGroups.map(group => <div key={group.label} role="group" aria-label={group.label} className="flex shrink-0 items-center gap-1 rounded-md border border-border bg-muted/40 p-1">
      {group.actions.map(action => <Fragment key={action.label}><DesignAction label={action.label} disabled={action.disabled} variant={'active' in action && action.active ? (scene ? 'secondary' : 'default') : 'outline'} aria-pressed={'active' in action ? action.active : undefined} onClick={action.run}><action.icon className={`h-4 w-4 ${'active' in action && action.active && !scene ? '' : group.color} ${action.label === 'Import JSON' && importing ? 'animate-spin' : ''}`} aria-hidden="true" /></DesignAction>{action.label === 'Select Objects' && groupControls}</Fragment>)}
    </div>)}
  </nav>;
  const header =     <header className="flex shrink-0 flex-wrap items-center gap-2 border-b pb-2"><div className="flex min-w-0 flex-wrap items-center gap-2"><Building2 className="h-5 w-5 text-cyan-400" /><h1 className="text-base font-semibold">ThreeD Design</h1><DesignFieldHelp label="ThreeD Design">Draw architectural content in the active Project Scene. Save Project stores editable parameters and existing Scene objects together. Export JSON makes a portable architectural backup. Wall centers and floor corners share node IDs.</DesignFieldHelp><span className="text-xs text-muted-foreground">{scene?.projectName ?? 'Local tools preview'}</span></div>
{drawingActions()}</header>;
  const importDialog = <DesignImportDialog open={importing} onOpenChange={setImporting} onImport={importFile} />;
  const copyLevelDialog = copyingLevel && canMoveToLevel && <DesignDuplicateLevelDialog levels={doc.levels}
    initialSourceId={activeLevelId || levelChoice} units={units} onCopy={copyLevel} onClose={() => setCopyingLevel(false)} />;
  const levelMoveDialog = canMoveToLevel && levelMoveRequest && <DesignMoveToLevelDialog
    levels={doc.levels.filter(item => !lockedLevelIds.includes(item.id))} sourceLevelIds={levelMoveRequest.sourceLevelIds} selectionCount={levelMoveRequest.count}
    units={units} newLevel={levelMoveRequest.newLevel} openingMove={levelMoveRequest.openingMove}
    onMove={applyLevelMove} onClose={() => setLevelMoveRequest(null)} />;
  const importStatus = <div data-testid="design-save-status" aria-live="polite" className="text-xs text-muted-foreground">{saving ? 'Saving Project...' : scene?.error ? 'Project save failed - edits retained' : dirty ? 'Unsaved Project changes' : 'No unsaved architecture changes'}{!canSave && ' / Sign in as the Project owner to edit.'}</div>;
  const workspaceProperties = <>
        <PersistentDetails storageId="design-name" open className="rounded-lg border border-border bg-card p-2 space-y-2" aria-label="Design and navigation"><summary className="cursor-pointer rounded px-1 py-1 hover:bg-muted focus-visible:outline-ring text-xs font-semibold"><Settings2 aria-hidden="true" className="mr-1 inline-block h-3.5 w-3.5 align-middle text-sky-500 dark:text-sky-400" />Design settings</summary><ProjectMeasurementUnits value={units} onChange={measurementUnits => changeWorkspace({ measurementUnits })} /><label className="block space-y-1 text-xs">Design name<DesignNameInput name={doc.name} onCommit={name => commit({ ...doc, name })} /></label>
        </PersistentDetails><PersistentDetails storageId="levels" open className="rounded-lg border border-border bg-card p-2 space-y-2" aria-label="Levels">
          <summary className="cursor-pointer rounded px-1 py-1 hover:bg-muted focus-visible:outline-ring text-xs font-semibold"><Layers aria-hidden="true" className="mr-1 inline-block h-3.5 w-3.5 align-middle text-cyan-600 dark:text-cyan-400" />Levels<DesignFieldHelp label="Levels">Choose the Level to edit. Move Level applies X, Y, and Z offsets to its Design objects together. X and Z move across the plan. Y changes the Level elevation.</DesignFieldHelp></summary>
          <label className="block space-y-1 text-xs">Active level<select aria-label="Active level" className="h-8 w-full rounded border border-input bg-background text-foreground px-2" value={activeLevelId} disabled={importing} onChange={event => chooseLevel(event.target.value)}>{!level && <option value="" disabled>No editable Level</option>}{[...doc.levels].sort((a, b) => a.elevation - b.elevation).map(level => <option key={level.id} disabled={lockedLevelIds.includes(level.id)} value={level.id}>{level.name} · {displayLength(level.elevation)}</option>)}</select></label>
          {level && <>
          <label className="block space-y-1 text-xs">Level name<Input aria-label="Level name" maxLength={60} value={level.name} disabled={importing} onChange={event => commit({ ...doc, levels: doc.levels.map(item => item.id === activeLevelId ? { ...item, name: event.target.value } : item) })} /></label>
          <Dimension units={units} label="Level elevation" positive={false} value={level.elevation} onChange={value => commit({ ...doc, levels: doc.levels.map(item => item.id === activeLevelId ? { ...item, elevation: value } : item) })} />
          <MoveLevelForm key={`${scene?.projectId ?? 'local'}:${level.id}:${units}`} units={units}
            disabled={!active || !canSave || importing || saving} onMove={offset => {
              const next = moveLevel(doc, level.id, offset);
              if (next === doc) { setMessage('No Level position changed.'); return; }
              cancel();
              commit(next);
              setTool('select');
              setMessage(`Moved ${level.name}.`);
            }} />
          </>}
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="outline" disabled={importing || doc.levels.length >= 20} onClick={addLevel}><Plus className="mr-1 h-3 w-3" />Add Level</Button>
            <Button size="sm" variant="outline" disabled={!canMoveToLevel || doc.levels.length >= 20} onClick={() => setCopyingLevel(true)}><Copy aria-hidden="true" className="size-3.5" />Duplicate Level</Button>
            <Button size="sm" variant="outline" disabled={importing || !level || doc.levels.length === 1} onClick={deleteLevel}><Trash2 className="mr-1 h-3 w-3" />Delete Level</Button>
          </div>
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label="Show active level in 2D and 3D" disabled={!level} checked={Boolean(level)} onChange={() => toggleLevel(activeLevelId)} />Show active level in 2D and 3D</label>
        </PersistentDetails>
        {scene && <PersistentDetails storageId="three-d-groups" className="space-y-2 rounded-lg border border-border bg-card p-2" aria-label="ThreeD Groups">
          <summary className="cursor-pointer rounded px-1 py-1 text-xs font-semibold hover:bg-muted focus-visible:outline-ring"><Group aria-hidden="true" className="mr-1 inline-block size-3.5 align-middle text-cyan-600 dark:text-cyan-400" />ThreeD Groups</summary>
          <label className="block space-y-1 text-xs">Select ThreeD Group
            <select aria-label="Select ThreeD Group" className="h-8 w-full rounded border border-input bg-background px-2 text-foreground" value="" disabled={!active || !draft.groups?.length} onChange={event => selectGroup(event.target.value)}>
              <option value="" disabled>{draft.groups?.length ? 'Choose a group' : 'No ThreeD Groups'}</option>
              {draft.groups?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
            </select>
          </label>
        </PersistentDetails>}
        <PersistentDetails storageId="navigation" open className="rounded-lg border border-border bg-card p-2 space-y-2" aria-label="Drawing navigation"><summary className="cursor-pointer rounded px-1 py-1 hover:bg-muted focus-visible:outline-ring text-xs font-semibold"><Eye aria-hidden="true" className="mr-1 inline-block h-3.5 w-3.5 align-middle text-violet-500 dark:text-violet-400" />View settings<DesignFieldHelp label="Drawing navigation">With Wall selected, drag between endpoints or click each endpoint. Use Alt-drag or middle-drag to pan while drawing. Pan works anywhere; wheel zooms at the pointer. Endpoint snapping uses 10 pixels. Shift constrains angles. Fit Plan frames the active level.</DesignFieldHelp></summary><label className="flex items-center gap-2 text-xs"><input type="checkbox" aria-label="Show roofs in 3D" checked={showRoofs} onChange={event => setShowRoofs(event.target.checked)} />Show roofs in 3D</label>
        <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={gridSnap} onChange={event => setGridSnap(event.target.checked)} />Snap to 6 in grid + endpoints</label>

        </PersistentDetails><PersistentDetails storageId="defaults" className="rounded-lg border border-border bg-card p-2"><summary className="cursor-pointer rounded px-1 py-1 hover:bg-muted focus-visible:outline-ring text-xs font-semibold"><PencilRuler aria-hidden="true" className="mr-1 inline-block h-3.5 w-3.5 align-middle text-amber-600 dark:text-amber-400" />Drawing defaults<DesignFieldHelp label="Drawing defaults">Defaults apply to new geometry. Select an existing object to edit its properties.</DesignFieldHelp></summary><div className="grid grid-cols-2 gap-2">{([{ field: 'wallHeight', label: 'Wall height' }, { field: 'wallThickness', label: 'Wall thickness' }, { field: 'floorThickness', label: 'Floor thickness' }, { field: 'doorHeight', label: 'Door height' }, { field: 'doorWidth', label: 'Door width' }, { field: 'windowHeight', label: 'Window height' }, { field: 'windowWidth', label: 'Window width' }, { field: 'windowSill', label: 'Window sill' }] as const).map(item => <Dimension units={units} key={item.field} label={item.label} value={doc.defaults[item.field]} onChange={value => commit({ ...doc, defaults: { ...doc.defaults, [item.field]: value } })} />)}</div></PersistentDetails>
      </>;
  const selectedFields = <>
          {namedObject && !selectedModel && <label className="block space-y-1 text-xs">Name<DesignNameInput key={namedObject.id} optional disabled={!canSave || importing} name={namedObject.name ?? ""} onCommit={name => {
            commit({ ...doc, version: doc.version >= 9 ? doc.version : 9, [collection]: (doc[collection] ?? []).map(item => {
              if (item.id !== namedObject.id) return item;
              const { name: previous, ...geometry } = item;
              return name ? { ...geometry, name } : geometry;
            }) });
          }} /></label>}
          {namedObject && !selectedModel && <fieldset disabled={!canSave || importing} className="min-w-0 space-y-2 rounded-md border border-border bg-muted/30 px-2 pb-2 text-xs">
            <legend className="px-1 font-semibold">Appearance</legend>
            {faceLabels && <DesignFaceFinishes key={namedObject.id} doc={doc} labels={faceLabels} request={detailsCard?.faceRequest}
              appearance={namedObject.appearance} textures={textures} loadTextures={loadTextures} userId={paletteUserId}
              disabled={!canSave || importing || saving} change={changeAppearance} />}
            {faceLabels && <p className="font-medium">Object finish</p>}
            <div className="flex items-center justify-between"><span>Color</span>
              <DesignColorPicker key={namedObject.id} color={planObjectColor(namedObject)} document={doc} userId={paletteUserId}
                disabled={!canSave || importing || saving} onApply={color => changeAppearance({ ...namedObject.appearance, color })} />
            </div>
            <label className="flex items-center justify-between">Hex color
              <input key={namedObject.id + planObjectColor(namedObject)} defaultValue={planObjectColor(namedObject)} maxLength={7}
                className="h-8 w-24 rounded-md border border-input bg-background px-2" pattern="#[0-9a-fA-F]{6}"
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
                onBlur={e => {
                  const color = e.currentTarget.value.toLowerCase();
                  if (/^#[0-9a-f]{6}$/.test(color)) {
                    if (color !== planObjectColor(namedObject)) changeAppearance({ ...namedObject.appearance, color });
                  } else e.currentTarget.value = planObjectColor(namedObject);
                }} />
            </label>
            <fieldset className="space-y-1">
              <legend>3D Scene transparency</legend>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={namedObject.appearance?.transparency === undefined} onChange={e => {
                  const appearance = { ...namedObject.appearance };
                  if (e.target.checked) delete appearance.transparency;
                  else appearance.transparency = 0;
                  changeAppearance(Object.keys(appearance).length ? appearance : undefined);
                }} />Scene Default
              </label>
              <label className="flex items-center justify-between">Transparency (%)
                <input type="number" min={0} max={100} step={1} required
                  className="w-24 rounded border bg-background px-2 disabled:opacity-50"
                  key={namedObject.id + ':' + namedObject.appearance?.transparency}
                  disabled={namedObject.appearance?.transparency === undefined}
                  defaultValue={namedObject.appearance?.transparency ?? ''}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
                  onBlur={e => {
                    const input = e.currentTarget;
                    if (!input.validity.valid) {
                      input.reportValidity();
                      input.value = String(namedObject.appearance?.transparency ?? '');
                    } else if (input.valueAsNumber !== namedObject.appearance?.transparency) {
                      changeAppearance({ ...namedObject.appearance, transparency: input.valueAsNumber });
                    }
                  }} />
              </label>
            </fieldset>
            <label className="block">Texture<select className="block h-8 w-full rounded-md border border-input bg-background px-2" value={namedObject.appearance?.texture ?? ''} onFocus={loadTextures} onChange={e => {
              const { texture, ...other } = namedObject.appearance ?? {};
              if (e.target.value) changeAppearance({ ...other, texture: e.target.value });
              else changeAppearance(Object.keys(other).length ? other : undefined);
            }}>
              <option value="">{finish ? `Default · ${designSurfaceFinishes[finish]}` : 'None'}</option>
              {namedObject.appearance?.texture && !textures.some(t => t.filePath === namedObject.appearance?.texture) && <option value={namedObject.appearance.texture}>Applied Texture</option>}
              {textures.map(t => <option key={t.filePath} value={t.filePath}>{t.textureName}</option>)}
            </select></label>
            {textureMessage && <p role="status">{textureMessage}</p>}
            <button type="button" disabled={!namedObject.appearance} onClick={() => changeAppearance()} className="rounded-md border border-input px-2 py-1 hover:bg-muted disabled:opacity-50">Reset appearance</button>
          </fieldset>}
          {selectedModel && onSaveModel && <DesignModelProperties key={selectedModel.id} model={selectedModel} save={onSaveModel} metersPerSceneUnit={metersPerSceneUnit ?? 1} busy={modelBusy} />}
          {(wall || floor || roof || stair) && properties && <fieldset disabled={Boolean(stair && (!canSave || importing))} className="min-w-0 space-y-2">
            <p className="break-all text-xs text-muted-foreground">ID: {selected} / Level: {displayed.levels.find(level => level.id === entityLevelId(displayed, selected!))?.name}</p>
            <DesignFieldHelp label="Object transforms">{stair ? "Position is the center of the flight. Width is measured across the treads. Run and rotation follow the flight from its start to its end." : "Position is the footprint center in Project metres, entered in the selected display units. Rotation is the first edge from +X toward +Z. Width/depth are world-axis extents. Shared corners also move connected entities; invalid host/opening changes reject together. Flip mirrors geometry, not a door handing flag."}</DesignFieldHelp>
            <div className="grid grid-cols-2 gap-2"><Dimension units={units} label="Position X" positive={false} value={properties.x} onChange={value => changeObject({field:'x',value})}/><Dimension units={units} label="Position Z" positive={false} value={properties.z} onChange={value => changeObject({field:'z',value})}/>
            {!wall && !(roof && displayed.roofOpenings.some(o => o.roofId === roof.id)) && <><Dimension units={units} label={stair ? "Width" : "Width X"} value={properties.width} onChange={value => changeObject({field:'width',value})}/><Dimension units={units} label={stair ? "Run" : "Depth Z"} value={properties.depth} onChange={value => changeObject({field:'depth',value})}/></>}
            <Scalar label="Rotation (degrees)" value={Number(properties.rotation.toFixed(4))} max={359.9999} onChange={value => changeObject({field:'rotation',value})}/></div>
            <div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => changeObject({field:'flipX'})}>Flip X</Button><Button size="sm" variant="outline" onClick={() => changeObject({field:'flipZ'})}>Flip Z</Button></div>
          </fieldset>}
          {stair && stairStart && flight && <fieldset disabled={!canSave || importing} className="space-y-2 text-xs">
            <legend className="font-semibold">Stair dimensions</legend>
            {stair.outline && <Button size="sm" variant="outline" onClick={() => {
              const saved = doc.stairs?.find(item => item.id === stair.id);
              if (saved) commit(setStairOutline(doc, saved));
            }}>Reset rectangle</Button>}
            <p>Start and end Y are measured from the flight’s Level.</p>
            <div className="grid grid-cols-2 gap-2">
              <Dimension units={units} label="Start Y" positive={false} value={stair.startY} onChange={value => updateStair('startY', value)} />
              <Dimension units={units} label="End Y" positive={false} value={stair.endY} onChange={value => updateStair('endY', value)} />
              <Dimension units={units} label="Step length" value={stair.stepLength} onChange={value => changeObject({ field: 'depth', value: value * flight.count })} />
              <Dimension units={units} label="Maximum step height" value={stair.stepHeight} onChange={value => updateStair('stepHeight', value)} />
            </div>
            <p>{flight.count} {flight.count === 1 ? 'step' : 'steps'} · Rise per step {displayLength(Math.abs(flight.rise))} · Total run {displayLength(flight.run)}</p>
            <details>
              <summary className="cursor-pointer">Starting edge position</summary>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <Dimension units={units} label="Start X" positive={false} value={stairStart.x} onChange={value => positionStair('x', value)} />
                <Dimension units={units} label="Start Z" positive={false} value={stairStart.z} onChange={value => positionStair('z', value)} />
              </div>
            </details>
          </fieldset>}
          {wall?.railing && <fieldset className="grid grid-cols-2 gap-2"><legend>Railing</legend>
            <Dimension units={units} label="Start base offset" positive={false} value={wall.elevation} onChange={value => updateWall('elevation', value)} />
            <Dimension units={units} label="Rail height" value={wall.height} onChange={value => updateWall('height', value)} />
            <Dimension units={units} label="Top rail thickness" value={wall.thickness} onChange={value => updateWall('thickness', value)} />
            {([['rise', 'End rise from start'], ['postSpacing', 'Maximum support spacing'], ['postWidth', 'Support width']] as const).map(([key, label]) =>
              <Dimension key={key} units={units} label={label} positive={key !== 'rise'} value={wall.railing![key]} onChange={value => commit({
                ...doc,
                walls: doc.walls.map(item => item.id === wall.id && item.railing ? { ...item, railing: { ...item.railing, [key]: value } } : item),
              })} />)}
          </fieldset>}
          {wall && !wall.railing && <><Dimension units={units} label="Length" value={distance(displayed.nodes.find(node => node.id === wall.start)!, displayed.nodes.find(node => node.id === wall.end)!)} onChange={value => changeObject({field: 'length', value})} />
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={wall.endHeight !== undefined} onChange={event => commit({ ...doc, version: doc.version === 5 ? 6 : doc.version, walls: doc.walls.map(entity => { if (entity.id !== wall.id) return entity; if (event.target.checked) return { ...entity, endHeight: entity.height }; const { endHeight, ...constant } = entity; return { ...constant, height: Math.max(entity.height, endHeight ?? entity.height) }; }) })} />Sloped top</label>
            <DesignFieldHelp label="Wall endpoint heights">Start and End follow the numbered wall corners below. Heights are relative to the wall base. One endpoint may be zero; the other must be at least one inch. Openings must fit below the slope. Turning Sloped top off keeps the taller height.</DesignFieldHelp>
            <div className="grid grid-cols-2 gap-2"><Dimension units={units} label={wall.endHeight === undefined ? 'Height' : 'Start height'} value={wall.height} positive={wall.endHeight === undefined} onChange={value => updateWall('height', value)} />{wall.endHeight !== undefined && <Dimension units={units} label="End height" value={wall.endHeight} positive={false} onChange={value => updateWall('endHeight', value)} />}<Dimension units={units} label="Thickness" value={wall.thickness} onChange={value => updateWall('thickness', value)} /><Dimension units={units} label="Base offset" value={wall.elevation} positive={false} onChange={value => updateWall('elevation', value)} /></div></>}
          {(floor?.surface === 'patio' || floor?.surface === 'driveway') && <label className="block space-y-1 text-xs">Surface type
            <select value={floor.surface} disabled={!canSave || importing} className="w-full rounded border bg-background p-1.5" onChange={event => {
              const surface = event.target.value;
              if (surface === 'patio' || surface === 'driveway') commit({
                ...doc,
                floors: doc.floors.map(item => item.id === floor.id ? { ...item, surface } : item),
              });
            }}>
              <option value="patio">Patio</option>
              <option value="driveway">Driveway</option>
            </select>
          </label>}
          {floor?.surface === 'deck' && <Dimension units={units} label="Post height" positive={false} value={floor.postHeight ?? DEFAULT_DECK_POST_HEIGHT} onChange={value => commit({
            ...doc,
            version: doc.version >= 18 ? doc.version : 18,
            stairs: doc.stairs ?? [],
            floors: doc.floors.map(item => item.id === floor.id ? { ...item, postHeight: value } : item),
          })} />}
          {floor && <><p className="text-xs">Area: {Number((Math.abs(signedArea(keys.map(key => displayed.nodes.find(node => node.id === key)!))) / (units === 'metric' ? 1 : (12 * INCH) ** 2)).toFixed(2))} {units === 'metric' ? 'm²' : 'sq ft'}</p><div className="grid grid-cols-2 gap-2"><Dimension units={units} label="Thickness" value={floor.thickness} onChange={value => updateFloor('thickness', value)} /><Dimension units={units} label={floor.surface ? "Top elevation above Level" : "Top offset"} value={floor.elevation} positive={false} onChange={value => updateFloor('elevation', value)} /></div></>}
          {roof && <div className="space-y-2"><DesignFieldHelp label="Roof properties">Roof elevation is the underside at its lowest eave, relative to the level. Thickness is vertical. Pitch is rise per 12 inches of run. Direction follows the gable ridge or shed contour from +X toward +Z. New roofs default to two-sided Gable. Choose One-sided roof while drawing for a Shed profile. Both start with 6/12 pitch, 0 degrees, 6 inch thickness and the default wall height. Roof Cutout and Skylight tools add hosted openings. Joins between roofs remain a later stage.</DesignFieldHelp><label className="block text-xs">Roof type<select aria-label="Roof type" className="h-8 w-full rounded border border-input bg-background text-foreground px-2" value={roof.kind} onChange={event => updateRoof('kind', event.target.value as DesignRoof['kind'])}><option value="flat">Flat</option><option value="shed">Shed (one-sided)</option><option value="gable">Gable (two-sided)</option></select></label><div className="grid grid-cols-2 gap-2"><Scalar label="Pitch (rise / 12)" value={roof.pitch} max={24} onChange={value => updateRoof('pitch', value)} /><Scalar label="Direction (degrees)" value={roof.direction} max={359.999999} onChange={value => updateRoof('direction', value)} /><Dimension units={units} label="Roof thickness" value={roof.thickness} onChange={value => updateRoof('thickness', value)} /><Dimension units={units} label="Eave offset" positive={false} value={roof.elevation} onChange={value => updateRoof('elevation', value)} /></div></div>}
          {roofOpening && <div className="space-y-2"><DesignFieldHelp label="Roof opening properties">Width and length are measured in plan, not along the slope. Along/across offsets are from the host roof's first corner in its direction/perpendicular axes. Roof Cutouts can meet the roof perimeter. Keep skylights one inch inside the roof and leave one inch between openings. Skylights also stay one inch from a pitched gable ridge. Drag within the host roof; deleting that roof removes its openings in the same Undo step.</DesignFieldHelp><p className="text-xs text-muted-foreground">Host roof: {displayed.roofs.find(roof => roof.id === roofOpening.roofId)?.kind} / {displayed.levels.find(level => level.id === entityLevelId(displayed, roofOpening.id))?.name}</p><label className="block text-xs">Opening type<select aria-label="Roof opening type" className="h-8 w-full rounded border border-input bg-background text-foreground px-2" value={roofOpening.kind} onChange={event => updateRoofOpening('kind', event.target.value as DesignRoofOpening['kind'])}><option value="cutout">Roof Cutout</option><option value="skylight" disabled={Boolean(roofOpening.outline)}>Skylight</option></select></label><div className="grid grid-cols-2 gap-2">{(['width', 'length', 'along', 'across'] as const).map(field => <Dimension units={units} key={field} label={field === 'along' ? 'Along offset' : field === 'across' ? 'Across offset' : field[0].toUpperCase() + field.slice(1)} positive={field === 'width' || field === 'length'} value={roofOpening[field]} onChange={value => updateRoofOpening(field, value)} />)}</div></div>}
          {opening?.kind === 'door' && <div className="space-y-2">
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={doorIsOpen(opening)} disabled={!canSave || importing} onChange={event => {
              const isOpen = event.target.checked;
              commit({ ...doc, version: doc.version >= 10 ? doc.version : 10, openings: doc.openings.map(item => item.id === opening.id ? { ...item, isOpen } : item) });
            }} />Open</label>
            <label className="block text-xs">Door operation
              <select className="block w-full rounded border bg-background p-2" disabled={!canSave || importing} value={opening.operation ?? ''} onChange={event => setDoorOperation(event.target.value as DoorOperation | '')}>
                <option value="">Default door</option>
                {Object.entries(doorOperations).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {doorIsHinged(opening) && <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
              <label className="block text-xs">Hinge side
                <DesignFieldHelp label="Hinge side">The start jamb is closest to the Wall’s first point. The end jamb is closest to its last point. The dashed arc in the 2D Canvas shows the selected Door’s swing.</DesignFieldHelp>
                <select className="block h-8 w-full rounded border bg-background px-2" value={opening.hingeSide ?? 'start'} disabled={!canSave || importing} onChange={event => setDoorHingeSide(event.target.value === 'end' ? 'end' : 'start')}>
                  <option value="start">Start jamb</option>
                  <option value="end">End jamb</option>
                </select>
              </label>
              <Button size="sm" variant="outline" className="h-8" aria-label="Flip hinge side" disabled={!canSave || importing} onClick={() => setDoorHingeSide(opening.hingeSide === 'end' ? 'start' : 'end')}>Flip Side</Button>
            </div>}
          </div>}
          {opening && <>{opening.kind === 'wall-cutout' && <Button size="sm" disabled={!canSave || importing} onClick={() => {
            cancel();
            setTool('wall-cutout');
            if (!active) scene?.onEditInPlan?.();
            detailsCard?.onClose();
          }}>Edit cutout outline</Button>}
            <div className="flex items-start gap-1">
              <p className="text-xs text-muted-foreground">
                Offset runs along the Wall from the start marked in the 2D Canvas.
                {opening.kind !== 'door' && ' Sill height is measured up from the Wall base.'}
              </p>
              <DesignFieldHelp label="Opening properties">Width follows the Wall. Height is the full opening height. Deleting the Wall removes its openings.</DesignFieldHelp>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Dimension units={units} label="Offset" positive={false} value={opening.offset} onChange={value => updateOpening('offset', value)} />
              <Dimension units={units} label="Width" value={opening.width} onChange={value => updateOpening('width', value)} />
              <Dimension units={units} label="Height" value={opening.height} onChange={value => updateOpening('height', value)} />
              {opening.kind !== 'door' && <Dimension units={units} label="Sill height" positive={false} value={opening.sill} onChange={value => updateOpening('sill', value)} />}
            </div>
          </>}
          {keys.map((key, index) => { const node = displayed.nodes.find(node => node.id === key)!; return <div key={key} className="mt-2 grid grid-cols-2 gap-2"><Dimension units={units} label={`Corner ${index + 1} X`} positive={false} value={node.x} onChange={value => commit(moveNodes(doc, new Map([[key, { x: value, z: node.z }]])))} /><Dimension units={units} label={`Corner ${index + 1} Z`} positive={false} value={node.z} onChange={value => commit(moveNodes(doc, new Map([[key, { x: node.x, z: value }]])))} /></div>; })}
          {(!!keys.length || !!opening || !!roofOpening) && <Button className="mt-3" size="sm" variant="destructive" onClick={remove}><Trash2 className="mr-1 h-4 w-4" />Delete Selected</Button>}
      </>;
  const outlineReadOnly = !canSave || importing || saving;
  const outlineEditor = editableOpening && opening && openingHost && (
    <Dialog key={`${scene?.projectId ?? 'local'}:${opening.id}:${cancelToken}`}
      onOpenChange={open => {
        if (open) setOpeningDirection(wallElevationDirection(doc, openingHost, scene?.getElevationCamera?.(), metersPerSceneUnit));
      }}>
      <DialogTrigger asChild>
        <Button type="button" size="sm" variant="outline" data-testid="open-opening-elevation">
          <PencilRuler aria-hidden="true" />{canSave ? 'Edit' : 'View'} {objectType} outline
        </Button>
      </DialogTrigger>
      <DialogContent
        data-testid="opening-elevation-dialog"
        layerClassName="z-[4800]"
        className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-5xl flex-col gap-3 overflow-y-auto overscroll-contain p-3 sm:max-w-5xl sm:p-5"
        aria-describedby={undefined}
        onEscapeKeyDown={event => {
          if ((event.target as Element)?.closest('svg[data-dragging="true"]')) event.preventDefault();
        }}
        onKeyDown={event => {
          event.stopPropagation();
          const key = event.key.toLowerCase();
          if ((event.ctrlKey || event.metaKey) && (key === 'z' || key === 'y')) {
            event.preventDefault();
            if (!outlineReadOnly && !(event.target as Element).closest('svg[data-dragging="true"]')) {
              stepHistory(key === 'y' || event.shiftKey, true);
            }
          }
        }}
      >
        <DialogHeader className="pr-7 text-left">
          <DialogTitle>{objectType} outline</DialogTitle>
        </DialogHeader>
        <OpeningElevation doc={doc} opening={editableOpening} displayed={opening} wall={openingHost} units={units} direction={openingDirection}
          showGrid={showOpeningGrid} onShowGridChange={setShowOpeningGrid} snapMetres={openingSnap}
          onSnapMetresChange={step => setOpeningSnaps(current => ({ ...current, [units]: step }))}
          disabled={outlineReadOnly} onPreview={previewUpdate} onCommit={commit} />
      </DialogContent>
    </Dialog>
  );
  const propertiesDisabled = loading || importing || !canSave;
  const propertiesPanel = <aside data-testid="design-properties" className={`threed-design-sections flex min-w-0 flex-col gap-2 [&>section]:min-w-0 ${scene ? '' : 'rounded-lg border border-border bg-background p-3'}`}>
    <fieldset disabled={propertiesDisabled} className="threed-design-sections flex min-w-0 flex-col gap-2 border-0 p-0">{workspaceProperties}</fieldset>
    {!showDetailsCard && <PersistentDetails storageId="selected-properties" open data-testid="design-selected-properties" className={`${scene ? 'order-first' : ''} space-y-2 rounded-lg border border-border bg-card p-2`}>
      <summary className="cursor-pointer rounded px-1 py-1 hover:bg-muted focus-visible:outline-ring text-xs font-semibold"><SlidersHorizontal aria-hidden="true" className="mr-1 inline-block h-3.5 w-3.5 align-middle text-emerald-600 dark:text-emerald-400" />{selectedModel ? 'Selected Model' : objectType ? `Selected ${objectType}` : 'Properties'}{selectedModel?.locked && <LockKeyhole aria-label="Model placement locked" className="ml-1.5 inline-block h-3.5 w-3.5 align-middle text-red-500" />}<DesignFieldHelp label="Object properties">Select in either view. {selectedModel?.locked ? 'This Model is locked for editing. Use Unlock Model in DetailsCard to change its position or size.' : 'Drag objects or corners to edit geometry. Hosted openings move along their host.'}</DesignFieldHelp></summary>
      {outlineEditor}
      <fieldset disabled={propertiesDisabled} className="min-w-0 space-y-2 border-0 p-0">{selectedFields}</fieldset>
    </PersistentDetails>}
  </aside>;
  const statusPanel = <PersistentDetails storageId="status" open aria-label="Design status" data-testid="design-status-section" className="shrink-0 rounded-lg border border-border bg-card p-2 text-xs">
    <summary className="cursor-pointer px-1 py-2 font-semibold"><Activity aria-hidden="true" className="mr-1 inline h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />Status<DesignFieldHelp label="Design status">Counts describe the whole Design, including hidden levels. Dimensions use the selected display units; 1 in = 0.0254 m. Geometry uses Project coordinates. Save Project retains architecture edits and supported workspace settings.</DesignFieldHelp></summary><div className="space-y-2">
    <p className="text-xs text-muted-foreground">{doc.walls.length} walls · {doc.floors.length} floors · {doc.stairs?.length ?? 0} stair flights · {doc.nodes.length} nodes · {doc.openings.length} openings / {doc.roofs.length} roofs / {doc.roofOpenings.length} roof openings</p>
    {importStatus}
    <p role="status" aria-live="polite">{message}</p>
    {(error || scene?.error) && <p role="alert" className="text-red-400">{error || scene?.error}</p>}
  </div></PersistentDetails>;
  const propertiesContentId = scene ? `design-properties-content-${scene.projectId}` : undefined;
  const controls = <div ref={controlsHost} id={propertiesContentId} hidden={!propertiesExpanded} className="threed-sidebar-scroll flex min-h-0 min-w-0 flex-col gap-2 overflow-auto overscroll-contain text-foreground [&_input]:min-w-0 [&_label]:min-w-0 [&_select]:max-w-full" data-testid="design-controls">{propertiesPanel}{statusPanel}</div>;
  const plan = <DesignPlan getElevationCamera={scene?.getElevationCamera} placedModelIds={scene?.placedModelIds} selectAllRequest={selectAllRequest} groups={draft.groups} groupSelectionRequest={groupSelectionRequest} onGroupChange={scene && canSave ? changeGroups : undefined} onMixedMove={commitMixedMove} selectedModel={selectedModel} onSaveModel={onSaveModel} modelBusy={modelBusy}
    lockedLevelIds={lockedLevelIds} onToggleLock={toggleLock} visibleLevelIds={visibleLevelIds} onChooseLevel={chooseLevel} onToggleLevel={toggleLevel} onOpenDetailsCard={scene?.onOpenDetailsCard}
    onMoveToLevel={canMoveToLevel ? requestLevelMove : undefined} movedLevelSelection={movedLevelSelection}
    contextActions={actionGroups} showObjectLabels={canSave ? workspace.showObjectLabels ?? true : readOnlyLabels} onShowObjectLabelsChange={showObjectLabels => { if (canSave) changeWorkspace({ showObjectLabels }); else setReadOnlyLabels(showObjectLabels); }} showMeasurements={canSave ? workspace.showMeasurements ?? false : readOnlyMeasurements} onShowMeasurementsChange={showMeasurements => { if (canSave) changeWorkspace({ showMeasurements }); else setReadOnlyMeasurements(showMeasurements); }} selectedModelId={selectedModelId} modelImages={modelImages}
    characters={characters} selectedCharacterId={selectedCharacterId}
    terrain={terrain} metersPerSceneUnit={metersPerSceneUnit} onModelSelect={onModelSelect} measurementUnits={units} frameRequest={frameRequest} embedded={Boolean(scene)} drawingActions={scene ? drawingActions : undefined} planView={workspace.plan} onViewChange={plan => changeWorkspace({ plan })} active={active} disabled={!canSave || importing} document={doc} displayDocument={displayed} activeLevelId={activeLevelId} selected={selected} tool={tool} gridSnap={gridSnap} onSelect={select} onCommit={commit} onPreview={previewUpdate} onMessage={setMessage} onDrawComplete={id => { setSelected(id); setTool('select'); }} cancelToken={cancelToken} />;
  if (scene) {
    const PropertiesChevron = propertiesExpanded ? ChevronDown : ChevronRight;
    const propertiesToggleLabel = propertiesExpanded ? 'Collapse Design Properties' : 'Expand Design Properties';
    const sceneProperties = <div id={`design-properties-${scene.projectId}`} tabIndex={-1} role="region" aria-label="Design Properties" data-testid="design-properties-panel" data-collapsed={!propertiesExpanded ? 'true' : undefined} className="threed-design-properties threed-workspace-panel threed-scene-panel-surface threed-scene-sidebar-size threed-compact-sidebar flex min-h-0 min-w-0 shrink-0 flex-col overflow-hidden rounded-md border p-3 shadow-xl backdrop-blur-md">
      <DetailsSectionScope.Provider value={`design:${scene.projectId}`}>
        <div className="threed-sidebar-heading flex min-w-0 shrink-0 flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 text-sm font-semibold">
            <Building2 aria-hidden="true" className="h-4 w-4 shrink-0 text-cyan-600 dark:text-cyan-300" />Design Properties
            <DesignFieldHelp label="Design Properties">Edit selected geometry and workspace settings. Save Project retains both.</DesignFieldHelp>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <Button type="button" variant="ghost" className="threed-design-properties-access h-11 px-2 text-xs" onClick={() => {
              const canvas = controlsHost.current?.closest('.threed-design-layout')?.querySelector<HTMLElement>('[data-testid="design-scene-column"]');
              canvas?.scrollIntoView({ block: 'start' });
              canvas?.focus({ preventScroll: true });
            }}>Back to canvases</Button>
            <Button type="button" variant="ghost" size="icon" className="threed-sidebar-close size-8 shrink-0"
              aria-label={propertiesToggleLabel} title={propertiesToggleLabel} aria-expanded={propertiesExpanded}
              aria-controls={propertiesContentId} onClick={() => setPropertiesExpanded(value => !value)}>
              <PropertiesChevron aria-hidden="true" className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
        {controls}
      </DetailsSectionScope.Provider>
    </div>;
    const properties = propertiesHost === undefined ? sceneProperties : propertiesHost && createPortal(sceneProperties, propertiesHost);
    return <div className="threed-design-editor relative flex h-full min-h-0 min-w-0 overflow-hidden" data-testid="home-editor">
      {importDialog}
      {copyLevelDialog}
      {levelMoveDialog}
      {showDetailsCard && createPortal(
        <DesignDetailsCard key={namedObject.id} name={namedObject.name} objectType={objectType} leftOffsetRem={detailsCard.leftOffsetRem}
          outlineEditor={outlineEditor} onClose={detailsCard.onClose} onSave={canSave ? scene.onSave : undefined} saving={saving}
          disabled={!canSave || importing} error={error || scene.error}>
          {selectedFields}
        </DesignDetailsCard>,
        detailsCard.host,
      )}
      {properties}
      <div className="threed-design-plan-column flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="threed-design-properties-access h-11 shrink-0 items-center border-b px-1">
          <Button type="button" variant="ghost" className="h-11 gap-2 px-3 text-xs" aria-controls={`design-properties-${scene.projectId}`} onClick={() => {
            setPropertiesExpanded(true);
            requestAnimationFrame(() => {
              const panel = controlsHost.current?.closest<HTMLElement>('.threed-design-properties');
              panel?.scrollIntoView({ block: 'start' });
              panel?.focus({ preventScroll: true });
            });
          }}><SlidersHorizontal aria-hidden="true" className="size-4" />Properties below canvases</Button>
        </div>
        {plan}
      </div>
    </div>;
  }
  return <div className="flex h-full min-h-0 flex-col gap-2 text-foreground" data-testid="home-editor">{header}{importDialog}{levelMoveDialog}{copyLevelDialog}
    <div className="min-h-0 flex-1 overflow-y-auto"><div data-testid="home-workspace" className="grid min-h-full min-w-0 gap-3 lg:h-full lg:min-h-[560px] lg:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)]"><div className="min-h-0 min-w-0 overflow-y-auto">{propertiesPanel}</div><div data-testid="home-viewports" className="grid min-h-[560px] min-w-0 grid-rows-2 gap-3">{plan}<Preview document={displayed} selected={selected} onSelect={select} visibleLevelId={visibleLevelIds} showRoofs={showRoofs} /></div></div></div>{statusPanel}
  </div>;
}
