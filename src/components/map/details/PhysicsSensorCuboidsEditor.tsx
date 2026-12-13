'use client';

import { PersistentDetails } from './PersistentDetails';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Copy, Crosshair, Loader2, Plus, Radio, Save, ScanSearch, Trash2 } from 'lucide-react';
import { SceneTransformActions, useSceneTransform } from '@/components/threed/transform/SceneTransformWorkspace';
import type { SceneOwnerPose } from '@/libraries/services/threed/transforms/scene-transform-core';
import { useSensorGroups } from '@/components/threed/physics/SensorGroupsWorkspace';
import { DetailsCardSection } from './DetailsCardSection';
import { DetailsCardActions } from './DetailsCardActions';
import {
  MAX_SENSOR_COUNT,
  MAX_SENSOR_NAME_LENGTH,
  readPhysicsSensorCuboids,
  validatePhysicsSensorCuboids,
  type PhysicsSensorBehavior,
  type PhysicsSensorCuboid,
  type PhysicsSensorDraftOptions,
} from '@/libraries/services/threed/physics/sensor-cuboid-core';

const newSensorId = () => `sensor_${crypto.randomUUID().replaceAll('-', '')}`;

export interface PhysicsSensorPlacementResult {
  requestId: number;
  markerId: number;
  sensorId: string;
  position: { x: number; y: number; z: number };
}

export function PhysicsSensorCuboidsEditor({
  selectedSensorId,
  parentAssetName,
  sensorDraftOptions,
  onSelectSensor,
  onOpenGroup,
  markerId,
  ownerKey,
  ownerPose,
  initialMetadata,
  saving,
  placementSensorId,
  placementResult,
  onBeginPlacement,
  onCancelPlacement,
  onZoomToSensor,
  onSave,
  onRegisterPendingSave,
}: {
  selectedSensorId: string | null;
  parentAssetName?: string;
  sensorDraftOptions?: PhysicsSensorDraftOptions;
  onSelectSensor?: (id: string | null) => void;
  onOpenGroup?: (groupId: string) => void;
  markerId: number;
  ownerKey: string;
  ownerPose: SceneOwnerPose;
  initialMetadata: unknown;
  saving: boolean;
  placementSensorId: string | null;
  placementResult: PhysicsSensorPlacementResult | null;
  onBeginPlacement: (sensor: PhysicsSensorCuboid, operation: 'place' | 'move') => void;
  onCancelPlacement: () => void;
  onZoomToSensor: (sensor: PhysicsSensorCuboid) => void;
  onSave: (markerId: number, sensors: readonly PhysicsSensorCuboid[]) => Promise<boolean>;
  onRegisterPendingSave?: (save: (() => Promise<boolean>) | null) => void;
}) {
  const entrySideId = useId();
  const transform = useSceneTransform();
  const groups = useSensorGroups();
  const { releaseOwner } = transform;
  useEffect(() => () => releaseOwner(ownerKey), [ownerKey, releaseOwner]);
  const editing = transform.session !== null;
  const initialSensors = useMemo(() => readPhysicsSensorCuboids(initialMetadata), [initialMetadata]);
  const [sensors, setSensors] = useState<PhysicsSensorCuboid[]>(() => initialSensors.map((sensor) => ({
    ...sensor,
    position: { ...sensor.position },
  })));
  const [lastPlacementRequest, setLastPlacementRequest] = useState(0);

  useEffect(() => {
    if (!placementResult || placementResult.markerId !== markerId || placementResult.requestId <= lastPlacementRequest) return;
    setLastPlacementRequest(placementResult.requestId);
    const next = sensors.map((sensor) => sensor.id === placementResult.sensorId
      ? { ...sensor, position: placementResult.position }
      : sensor);
    setSensors(next);
    onSave(markerId, next);
  }, [lastPlacementRequest, markerId, onSave, placementResult, sensors]);

  const initialSensorIds = useMemo(() => new Set(initialSensors.map((sensor) => sensor.id)), [initialSensors]);
  const collectionValidation = useMemo(() => validatePhysicsSensorCuboids(sensors), [sensors]);
  const dirty = !collectionValidation.success || JSON.stringify(collectionValidation.sensors) !== JSON.stringify(initialSensors);
  const saveTransform = transform.session?.ownerKey === ownerKey ? transform.save : null;
  useLayoutEffect(() => {
    if (!onRegisterPendingSave || (!dirty && !saveTransform)) return;
    onRegisterPendingSave(async () => {
      if (saveTransform) return saveTransform();
      if (!collectionValidation.success) throw new Error(collectionValidation.error);
      return onSave(markerId, collectionValidation.sensors);
    });
    return () => onRegisterPendingSave(null);
  }, [collectionValidation, dirty, markerId, onRegisterPendingSave, onSave, saveTransform]);
  const canSave = dirty && collectionValidation.success && !saving && !editing && !placementSensorId;
  const saveStatus = saving ? 'Saving…' : !collectionValidation.success ? 'Check fields' : dirty ? 'Unsaved changes' : 'Saved';
  const savedSensor = initialSensors.find(sensor => sensor.id === selectedSensorId);
  const selectedSensor = sensors.find(sensor => sensor.id === selectedSensorId);
  const movingSensor = Boolean(savedSensor && placementSensorId === savedSensor.id);
  const moveSensorLabel = movingSensor ? 'Cancel Placement' : 'Move Sensor';
  const savedGroup = savedSensor?.groupId ? groups?.groups.find(group => group.id === savedSensor.groupId) : undefined;
  const canDuplicate = Boolean(savedSensor && onSelectSensor && !dirty && !saving && !editing
    && !placementSensorId && sensors.length < MAX_SENSOR_COUNT);
  const duplicateSensor = () => {
    if (!savedSensor || !canDuplicate) return;
    const names = new Set(sensors.map(sensor => sensor.name.toLowerCase()));
    let copyNumber = 1;
    const copyName = () => {
      const suffix = copyNumber === 1 ? ' (Copy)' : ` (Copy ${copyNumber})`;
      return savedSensor.name.slice(0, MAX_SENSOR_NAME_LENGTH - suffix.length).trimEnd() + suffix;
    };
    while (names.has(copyName().toLowerCase())) copyNumber++;
    const copy: PhysicsSensorCuboid = {
      ...savedSensor,
      id: newSensorId(),
      name: copyName(),
      position: { ...savedSensor.position },
    };
    setSensors(current => [...current, copy]);
    onSelectSensor?.(copy.id);
  };
  const updateSensor = (id: string, patch: Partial<PhysicsSensorCuboid>) => setSensors((current) => current.map(
    (sensor) => sensor.id === id ? { ...sensor, ...patch } : sensor,
  ));

  const creating = useRef(false);
  useEffect(() => {
    if (selectedSensorId !== '__new__') { creating.current = false; return; }
    if (creating.current || saving || editing || sensors.length >= MAX_SENSOR_COUNT) return;
    creating.current = true;
    const sensor: PhysicsSensorCuboid = {
      id: newSensorId(),
      name: `${sensorDraftOptions?.goal ? 'Goal' : 'Sensor'} ${sensors.length + 1}`,
      behavior: 'counter',
      detection: 'movable-ball',
      direction: 'bidirectional',
      entrySide: 'positive-z',
      groupId: sensorDraftOptions?.groupId ?? null,
      position: { x: 0, y: 1, z: 0 },
      width: 2,
      height: 2,
      depth: 0.35,
      rotationY: 0,
    };
    setSensors((current) => [...current, sensor]);
    onSelectSensor?.(sensor.id);
  }, [selectedSensorId, sensorDraftOptions, saving, editing, sensors.length, onSelectSensor]);

  return <>
    {savedSensor && selectedSensor && <DetailsCardActions labels={[moveSensorLabel, 'Zoom to Sensor']}>
      <button type="button" aria-label={moveSensorLabel} aria-pressed={movingSensor} disabled={saving || editing}
        onClick={() => movingSensor ? onCancelPlacement() : onBeginPlacement(selectedSensor, 'move')}
        className="order-1 flex h-7 w-7 items-center justify-center rounded bg-foreground/5 text-foreground/60 hover:bg-foreground/10 aria-pressed:bg-amber-500/25 aria-pressed:text-amber-700 dark:aria-pressed:text-amber-200 disabled:opacity-40">
        <Crosshair aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
      <button type="button" aria-label="Zoom to Sensor" disabled={saving || Boolean(placementSensorId) || editing}
        onClick={() => onZoomToSensor(selectedSensor)}
        className="-order-2 flex h-7 w-7 items-center justify-center rounded bg-foreground/5 text-foreground/60 hover:bg-foreground/10 hover:text-foreground disabled:opacity-40">
        <ScanSearch aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
    </DetailsCardActions>}
    {savedSensor && onSelectSensor && <DetailsCardActions labels={['Duplicate Sensor']}>
      <button type="button" aria-label="Duplicate Sensor" title="Duplicate Sensor" disabled={!canDuplicate}
        onClick={duplicateSensor}
        className="-order-1 flex h-7 w-7 items-center justify-center rounded bg-foreground/5 text-foreground/60 transition-colors hover:bg-foreground/10 hover:text-foreground disabled:opacity-40">
        <Copy aria-hidden="true" className="h-3.5 w-3.5" />
      </button>
    </DetailsCardActions>}
    {selectedSensor && <DetailsCardActions labels={['Save Sensor']}>
      <button type="button" aria-label="Save Sensor" title="Save Sensor" aria-busy={saving} disabled={!canSave}
        onClick={() => onSave(markerId, sensors)}
        className="order-3 flex h-7 w-7 items-center justify-center rounded bg-foreground/5 text-foreground/60 enabled:bg-cyan-500/20 enabled:text-cyan-800 enabled:hover:bg-cyan-500/35 disabled:opacity-40 dark:enabled:text-cyan-200">
        {saving ? <Loader2 aria-hidden="true" className="h-3.5 w-3.5 animate-spin" /> : <Save aria-hidden="true" className="h-3.5 w-3.5" />}
      </button>
    </DetailsCardActions>}
    <DetailsCardSection
      key={selectedSensorId ?? 'sensor-list'}
      title={selectedSensorId ? 'Sensor Settings' : 'Physics Sensors'}
      help="Attach up to eight detection boxes to this asset. Detect selects Movable Balls or Model Bodies. Save Sensor keeps its setup. Save Project keeps runtime counts."
      defaultOpen={Boolean(selectedSensorId)}
      summaryAside={<>
        {selectedSensor && <span role="status" className="text-[9px] font-normal text-muted-foreground">{saveStatus}</span>}
        <span className="text-[9px] text-foreground/40">{sensors.length}/{MAX_SENSOR_COUNT}</span>
      </>}
    >

      {!collectionValidation.success && (
        <p role="alert" className="text-[10px] text-red-800 dark:text-red-200">{collectionValidation.error} Correct that sensor before saving.</p>
      )}
      {!selectedSensorId && (dirty ? (
        <button type="button" disabled={!canSave}
          onClick={() => onSave(markerId, sensors)}
          className="flex w-full items-center justify-center gap-1 rounded bg-cyan-600/30 px-2 py-1.5 text-[10px] font-medium text-cyan-800 dark:text-cyan-100 hover:bg-cyan-600/55 disabled:opacity-40">
          {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />} Save Sensors
        </button>
      ) : (
        <p role="status" className="rounded border border-foreground/10 bg-black/10 px-2 py-1.5 text-center text-[10px] text-foreground/55">Saved</p>
      ))}
      {selectedSensorId === '__new__' && sensors.length >= MAX_SENSOR_COUNT && <p role="alert" className="text-xs text-amber-800 dark:text-amber-200">This asset already has eight sensors. Select an existing sensor to edit or delete it.</p>}
      <div className="space-y-2">
        {sensors.filter(sensor => !selectedSensorId || sensor.id === selectedSensorId).map((sensor, index) => {
          if (!selectedSensorId) return <button key={sensor.id} type="button" className="block w-full rounded border border-foreground/15 p-2 text-left text-xs hover:bg-foreground/10" onClick={() => onSelectSensor?.(sensor.id)}>{sensor.name} →</button>;
          const placing = placementSensorId === sensor.id;
          const transformDraft = transform.session?.objectKey === `${ownerKey}:${sensor.id}` ? transform.session.draft : null;
          const isNewSensor = !initialSensorIds.has(sensor.id);
          const updatePosition = (axis: 'x' | 'y' | 'z', value: number) => updateSensor(sensor.id, {
            position: { ...sensor.position, [axis]: value },
          });
          return (
            <div key={sensor.id} className="flex flex-col gap-2 rounded border border-cyan-200/15 bg-black/15 p-2">
              <div className="flex items-center gap-1.5">
                <input value={sensor.name} maxLength={MAX_SENSOR_NAME_LENGTH} disabled={saving || editing}
                  aria-label={`Physics Sensor ${index + 1} name`}
                  onChange={(event) => updateSensor(sensor.id, { name: event.target.value })}
                  className="h-7 min-w-0 flex-1 rounded border border-foreground/10 bg-foreground/5 px-2 text-[10px] text-foreground" />
                <select value={sensor.behavior} disabled={saving || editing}
                  aria-label={`${sensor.name} behavior`}
                  onChange={(event) => updateSensor(sensor.id, { behavior: event.target.value as PhysicsSensorBehavior })}
                  className="h-7 rounded border border-foreground/10 bg-background/80 px-1 text-[10px] text-foreground">
                  <option value="trigger">Trigger</option>
                  <option value="counter">Count Entries</option>
                </select>

              </div>
              <div className="grid grid-cols-2 gap-1 text-[10px]">
                <label>Detect
                  <select aria-label={`${sensor.name} detection`} value={sensor.detection} disabled={saving || editing} onChange={event => updateSensor(sensor.id, { detection: event.target.value as PhysicsSensorCuboid['detection'] })} className="w-full rounded border border-foreground/10 p-1">
                    <option value="movable-ball">Movable Balls</option>
                    <option value="model">Model Bodies</option>
                  </select>
                </label>
                <label>Sensor Group
                  <select aria-label={`${sensor.name} group`} value={sensor.groupId ?? ''} disabled={saving || editing || groups?.loading} onChange={event => updateSensor(sensor.id, { groupId: event.target.value || null })} className="w-full rounded border border-foreground/10 p-1">
                    <option value="">Ungrouped</option>
                    {sensor.groupId && !groups?.groups.some(group => group.id === sensor.groupId) && <option value={sensor.groupId}>Unavailable group</option>}
                    {groups?.groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
                  </select>
                </label>
              </div>
              <label className="text-[10px]">Direction
                <select aria-label={`${sensor.name} direction`} value={sensor.direction ?? 'bidirectional'} disabled={saving || editing}
                  onChange={event => updateSensor(sensor.id, { direction: event.target.value as PhysicsSensorCuboid['direction'] })}
                  className="w-full rounded border border-foreground/10 p-1">
                  <option value="bidirectional">Bi-directional · Either side</option>
                  <option value="unidirectional">Uni-directional · One side</option>
                </select>
              </label>
              {sensor.direction === 'unidirectional' && <>
                <label className="text-[10px]">Direction Axes
                  <select aria-label={`${sensor.name} direction axes`} value={sensor.directionSpace ?? 'world'} disabled={saving || editing}
                    onChange={event => updateSensor(sensor.id, { directionSpace: event.target.value as PhysicsSensorCuboid['directionSpace'] })}
                    className="w-full rounded border border-foreground/10 p-1">
                    <option value="world">Scene X/Z coordinates</option>
                    <option value="local">Rotate direction with sensor</option>
                  </select>
                </label>
                <div className="text-[10px]">
                  <div className="flex items-center gap-1">
                    <label htmlFor={entrySideId}>Accepted Travel Direction</label>
                    <ModelFieldHelp label="Accepted Travel Direction">The arrow shows the accepted direction. Scene axes follow the displayed coordinates regardless of sensor rotation. Reverse the direction if the arrow points out of the goal. The body must leave the sensor before another entry counts.</ModelFieldHelp>
                  </div>
                  <select id={entrySideId} aria-label={`${sensor.name} entry side`} value={sensor.entrySide ?? 'positive-z'} disabled={saving || editing}
                    onChange={event => updateSensor(sensor.id, { entrySide: event.target.value as PhysicsSensorCuboid['entrySide'] })}
                    className="w-full rounded border border-foreground/10 p-1">
                    <option value="positive-z">+Z → −Z (Z decreases)</option>
                    <option value="negative-z">−Z → +Z (Z increases)</option>
                    <option value="positive-x">+X → −X (X decreases)</option>
                    <option value="negative-x">−X → +X (X increases)</option>
                  </select>
                </div>
              </>}
              <section className="rounded border border-cyan-300/15 bg-cyan-950/15 p-1.5" aria-label="Sensor placement">
                <div className="mb-1 flex items-center justify-between gap-2 text-[9px] font-semibold uppercase tracking-wide text-cyan-800/80 dark:text-cyan-100/80">
                  <span>Placement</span>
                  {placing && <span className="text-amber-800 dark:text-amber-100">Scene click active</span>}
                  {transformDraft && <span className="text-cyan-800 dark:text-cyan-100">Mouse handles active</span>}
                </div>
                {placing && <p role="status" className="mb-1 text-[9px] leading-relaxed text-amber-800/85 dark:text-amber-100/85">Click a Scene surface to set this sensor’s position.</p>}
                {isNewSensor && <div className="grid grid-cols-2 gap-1">
                  <button type="button" disabled={saving || editing}
                    onClick={() => placing ? onCancelPlacement() : onBeginPlacement(sensor, 'place')}
                    className={`flex items-center justify-center gap-1 rounded border px-2 py-1 text-[10px] ${placing ? 'border-amber-300/30 bg-amber-500/20 text-amber-800 dark:text-amber-100' : 'border-cyan-300/20 text-cyan-800 dark:text-cyan-100 hover:bg-cyan-500/10'}`}>
                    <Crosshair aria-hidden="true" className="h-3 w-3" /> {placing ? 'Cancel Placement' : 'Place Sensor'}
                  </button>
                  <button type="button" disabled={saving || placing || editing}
                    onClick={() => onZoomToSensor(sensor)}
                    title="Zoom to Sensor"
                    className="flex items-center justify-center gap-1 rounded border border-violet-300/20 px-2 py-1 text-[10px] text-violet-100 hover:bg-violet-500/10 disabled:opacity-40">
                    <ScanSearch className="h-3 w-3" /> Zoom to Sensor
                  </button>
                </div>}
                <button type="button" disabled={saving || editing}
                  onClick={() => {
                    onCancelPlacement();
                    transform.begin({
                      ownerKey, objectKey: `${ownerKey}:${sensor.id}`, name: sensor.name,
                      owner: ownerPose, dimensions: [sensor.width, sensor.height, sensor.depth],
                      draft: { position: { ...sensor.position }, rotationY: sensor.rotationY, width: sensor.width, height: sensor.height, depth: sensor.depth },
                      commit: async draft => {
                        const next = sensors.map(item => item.id === sensor.id ? { ...item, ...draft } : item);
                        const validation = validatePhysicsSensorCuboids(next);
                        if (!validation.success) throw new Error(validation.error);
                        const success = await onSave(markerId, validation.sensors);
                        if (success) setSensors([...validation.sensors]);
                        return success;
                      },
                    });
                  }}
                  className="mt-1 w-full rounded border border-cyan-300/30 bg-cyan-600/20 px-2 py-1.5 text-[10px] text-cyan-800 dark:text-cyan-100 disabled:opacity-40">
                  Transform Sensor · Mouse Handles
                </button>
                {transform.session?.objectKey === `${ownerKey}:${sensor.id}` && <SceneTransformActions />}
              </section>
              <section aria-label="Sensor dimensions and rotation">
                <div className="mb-1 flex items-center gap-1">
                  <h3 className="text-[9px] font-semibold uppercase tracking-wide text-foreground/55">Dimensions and Rotation</h3>
                  <ModelFieldHelp label="Dimensions and Rotation">Local offsets and dimensions use Scene units. Rotation uses degrees.</ModelFieldHelp>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(['x', 'y', 'z'] as const).map((axis) => (
                    <label key={axis} className="text-[8px] text-foreground/45">Local {axis.toUpperCase()}
                      <input type="number" step="0.1" value={Number((transformDraft?.position ?? sensor.position)[axis].toFixed(3))} disabled={saving || editing}
                        onChange={(event) => updatePosition(axis, Number(event.target.value))}
                        className="mt-0.5 h-6 w-full rounded border border-foreground/10 bg-foreground/5 px-1 text-[9px] text-foreground" />
                    </label>
                  ))}
                </div>
                <div className="mt-1 grid grid-cols-4 gap-1">
                  {(['width', 'height', 'depth', 'rotationY'] as const).map((field) => (
                    <label key={field} className="text-[8px] text-foreground/45">
                      {field === 'rotationY' ? 'Y rotation °' : field[0].toUpperCase() + field.slice(1)}
                      <input type="number" min={field === 'rotationY' ? undefined : 0.05} step="0.05"
                        value={Number((transformDraft?.[field] ?? sensor[field]).toFixed(3))} disabled={saving || editing}
                        onChange={(event) => updateSensor(sensor.id, { [field]: Number(event.target.value) })}
                        className="mt-0.5 h-6 w-full rounded border border-foreground/10 bg-foreground/5 px-1 text-[9px] text-foreground" />
                    </label>
                  ))}
                </div>
              </section>
              <PersistentDetails storageId="remove-sensor" className="border-t border-foreground/10 pt-1.5">
                <summary className="cursor-pointer text-[9px] text-red-800/75 dark:text-red-200/75">Remove sensor</summary>
                <button type="button" disabled={saving || editing} aria-label={`Delete ${sensor.name}`}
                  onClick={() => {
                    if (placing) onCancelPlacement();
                    const next = sensors.filter(item => item.id !== sensor.id);
                    if (!initialSensorIds.has(sensor.id)) { setSensors(next); onSelectSensor?.(null); }
                    else void onSave(markerId, next).then(success => { if (success) { setSensors(next); onSelectSensor?.(null); } });
                  }}
                  className="mt-1 flex w-full items-center justify-center gap-1 rounded border border-red-300/20 px-2 py-1.5 text-[10px] text-red-800 dark:text-red-200 hover:bg-red-500/20">
                  <Trash2 className="h-3 w-3" /> Delete Sensor
                </button>
              </PersistentDetails>
            </div>
          );
        })}
      </div>

      {!selectedSensorId && <button type="button" disabled={saving || editing || sensors.length >= MAX_SENSOR_COUNT}
        onClick={() => {
          onSelectSensor?.('__new__');
        }}
        className="flex w-full items-center justify-center gap-1 rounded border border-foreground/10 px-2 py-1.5 text-[10px] text-foreground/70 hover:bg-foreground/10 disabled:opacity-40">
        <Plus className="h-3 w-3" /> Add Sensor
      </button>}

    </DetailsCardSection>
    {selectedSensorId && parentAssetName && onSelectSensor && <button type="button"
      onClick={() => onSelectSensor(null)}
      className="mt-2 rounded border border-foreground/10 px-2 py-1.5 text-left text-xs text-cyan-800 hover:bg-foreground/10 dark:text-cyan-200">
      ← {parentAssetName} · Parent asset
    </button>}
    {savedGroup && onOpenGroup && <button type="button"
      aria-label={`Open Sensor Group: ${savedGroup.name}`}
      disabled={dirty || saving || editing || Boolean(placementSensorId)}
      onClick={() => onOpenGroup(savedGroup.id)}
      className="mt-2 flex items-center gap-1.5 rounded border border-foreground/10 px-2 py-1.5 text-left text-xs text-cyan-800 hover:bg-foreground/10 disabled:opacity-50 dark:text-cyan-200">
      <Radio aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="min-w-0 break-words"><span className="text-muted-foreground">Sensor Group · </span>{savedGroup.name}</span>
    </button>}
  </>;
}
