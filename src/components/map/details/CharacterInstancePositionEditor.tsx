'use client';
import { DetailsCardActions } from './DetailsCardActions';

import { CHARACTER_PHYSICS_FIELDS, resolveCharacterPhysics, parseCharacterPhysicsSettings, convertCharacterPhysicsToMetres, type CharacterPhysics, type CharacterPhysicsSettings } from '@/libraries/services/threed/characters/character-physics';
import { CHARACTER_CAPSULE_RADIUS, CHARACTER_CAPSULE_HALF_HEIGHT } from '@/libraries/services/threed/characters/character-controller-dimensions';
import { useEffect, useId, useState } from 'react';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Crosshair, Loader2, Save, Trash2 } from 'lucide-react';
import { DetailsCardSection } from './DetailsCardSection';
import { formatCharacterNumber } from './character-number';

export function CharacterInstancePositionEditor({
  markerId,
  moveActive = false,
  onMoveToggle,
  initialPosition,
  initialRotation = 0,
  initialScaleMultiplier = 1,
  initialPhysics,
  metersPerSceneUnit,
  movable = false,
  disabled,
  updating,
  deleting,
  onSave,
  onDelete,
}: {
  moveActive?: boolean;
  onMoveToggle?: (markerId:number) => void;
  markerId: number;
  initialRotation?: number;
  initialScaleMultiplier?: number;
  initialPhysics?: unknown;
  metersPerSceneUnit?: number;
  movable?: boolean;
  initialPosition: { x: number; y: number; z: number };
  disabled: boolean;
  updating: boolean;
  deleting: boolean;
  onSave: (markerId: number, position: { positionX: number; positionY: number; positionZ: number; rotation: number; scaleMultiplier: number; characterPhysics?: CharacterPhysicsSettings }) => void;
  onDelete: (markerId: number) => void;
}) {
  let initialPhysicsIssue = '';
  const initialSettings = (() => {
    try { return parseCharacterPhysicsSettings(initialPhysics); }
    catch (error) {
      if (initialPhysics && typeof initialPhysics === 'object' && ('version' in initialPhysics || 'units' in initialPhysics || 'values' in initialPhysics)) {
        initialPhysicsIssue = error instanceof Error ? error.message : 'Unsupported saved physics settings.';
      }
      return resolveCharacterPhysics(initialPhysics);
    }
  })();
  const [physicsUnit, setPhysicsUnit] = useState<number | null>('version' in initialSettings ? initialSettings.metresPerSceneUnit : null);
  const [physics, setPhysics] = useState(() => Object.fromEntries(Object.entries('version' in initialSettings ? initialSettings.values : initialSettings).map(([key, value]) => [key, String(value)])));
  const [physicsError, setPhysicsError] = useState('');
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const scaleId = useId();
  const calibrationValid = typeof metersPerSceneUnit === 'number' && Number.isFinite(metersPerSceneUnit) && metersPerSceneUnit > 0;
  const fieldFactor = (key: string) => key === 'mass' ? 1 : (physicsUnit ?? 1);
  const physicsValid = !initialPhysicsIssue && (physicsUnit === null || (calibrationValid && physicsUnit === metersPerSceneUnit)) && Object.entries(CHARACTER_PHYSICS_FIELDS).every(([key, field]) => physics[key].trim() !== '' && Number.isFinite(Number(physics[key])) && Number(physics[key]) >= field.min * fieldFactor(key) && Number(physics[key]) <= field.max * fieldFactor(key));
  const physicsValues = Object.fromEntries(Object.entries(physics).map(([key, value]) => [key, Number(value)])) as CharacterPhysics;
  const physicsSettings: CharacterPhysicsSettings = physicsUnit === null ? physicsValues : { version: 1, units: 'metres', metresPerSceneUnit: physicsUnit, values: physicsValues };
  const originalValues = 'version' in initialSettings ? initialSettings.values : initialSettings;
  const physicsDirty = physicsUnit !== ('version' in initialSettings ? initialSettings.metresPerSceneUnit : null) || Object.entries(originalValues).some(([key, value]) => Number(physics[key]) !== value);
  const [scale, setScale] = useState(String(initialScaleMultiplier));
  useEffect(() => { setScale(String(initialScaleMultiplier)); }, [initialScaleMultiplier]);
  const scaleValid = scale.trim() !== '' && Number.isFinite(Number(scale)) && Number(scale) >= 0.01 && Number(scale) <= 1000;
  const [rotation, setRotation] = useState(String(initialRotation));
  useEffect(() => { setRotation(String(initialRotation)); }, [initialRotation]);
  const [positionX, setPositionX] = useState(String(initialPosition.x));
  const [positionY, setPositionY] = useState(String(initialPosition.y));
  const [positionZ, setPositionZ] = useState(String(initialPosition.z));

  useEffect(() => {
    // Wait for live Ecctrl coordinates to settle before updating the draft.
    const syncTimer = window.setTimeout(() => {
      setPositionX(String(initialPosition.x));
      setPositionY(String(initialPosition.y));
      setPositionZ(String(initialPosition.z));
    }, disabled ? 180 : 0);
    return () => window.clearTimeout(syncTimer);
  }, [disabled, initialPosition.x, initialPosition.y, initialPosition.z]);

  const position = {
    positionX: Number(positionX),
    positionY: Number(positionY),
    positionZ: Number(positionZ),
  };
  const valid = scaleValid && rotation.trim() !== '' && Number.isFinite(Number(rotation)) && Math.abs(Number(rotation)) <= 360
    && physicsValid && Object.values(position).every(
    (value) => Number.isFinite(value) && Math.abs(value) <= 1_000_000,
  );
  const dirty = Number(scale) !== initialScaleMultiplier || Number(rotation) !== initialRotation || (movable && physicsDirty)
    || position.positionX !== initialPosition.x
    || position.positionY !== initialPosition.y
    || position.positionZ !== initialPosition.z;
  const editStatus = disabled ? 'Release Control to edit' : updating ? 'Saving…' : dirty ? (valid ? 'Unsaved changes' : 'Check fields') : '';
  // Format only the display so unrelated edits retain exact placement and physics.
  const numberDisplay = (field: string, value: string) => ({
    value: focusedField === field ? value : formatCharacterNumber(value),
    onFocus: () => setFocusedField(field),
    onBlur: () => setFocusedField(null),
  });
  const distanceUnit = physicsUnit === null ? 'Scene Units' : 'm';
  const speedUnit = physicsUnit === null ? 'Scene Units/s' : 'm/s';

  return (
    <div className="contents">
      <DetailsCardActions labels={['Save Character', moveActive ? 'Cancel Move' : 'Move Character', 'Delete Character']}>
        <button
          type="button"
          disabled={!valid || disabled || updating || deleting}
          onClick={(event) => {
            event.stopPropagation();
            onSave(markerId, { ...position, scaleMultiplier: Number(scale), rotation: Number(rotation), ...(movable ? { characterPhysics: physicsSettings } : {}) });
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded bg-violet-600/35 px-2 py-1.5 text-[11px] font-medium text-violet-100 transition-colors hover:bg-violet-600/60 hover:text-white disabled:cursor-not-allowed disabled:bg-foreground/5 disabled:text-foreground/30"
        >
          {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          Save Character
        </button>
      <button type="button" disabled={disabled || updating || deleting || (!moveActive && dirty) || !onMoveToggle} aria-pressed={moveActive}
        onClick={event=>{event.stopPropagation();onMoveToggle?.(markerId);}}
        className="flex items-center justify-center gap-1 rounded bg-amber-600/30 px-1.5 py-1.5 text-[10px] font-medium text-amber-800 dark:text-amber-100 hover:bg-amber-600/55 disabled:opacity-40">
        <Crosshair className="h-3.5 w-3.5" />{moveActive ? 'Cancel Move' : <>Move Character</>}
      </button>
        <button
          type="button"
          disabled={disabled || updating || deleting}
          onClick={(event) => {
            event.stopPropagation();
            if (!window.confirm('Remove this Character from the ThreeD Project? The reusable Character will remain available in the Library.')) return;
            onDelete(markerId);
          }}
          className="flex w-full items-center justify-center gap-1.5 rounded bg-red-600/30 px-2 py-1.5 text-[11px] font-medium text-red-800 dark:text-red-100 transition-colors hover:bg-red-600/55 hover:text-white disabled:cursor-not-allowed disabled:bg-foreground/5 disabled:text-foreground/30"
        >
          {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
          Delete Character
        </button>
      </DetailsCardActions>
      <DetailsCardSection title="Position" storageId="Module / Position" help="Position uses Scene Units." className="order-4">
        {editStatus && <p role="status" className={`text-[9px] ${valid ? 'text-amber-800 dark:text-amber-200' : 'text-red-800 dark:text-red-300'}`}>{editStatus}</p>}
        <div className="grid grid-cols-3 gap-1.5">
          {([
            ['X', positionX, setPositionX],
            ['Y', positionY, setPositionY],
            ['Z', positionZ, setPositionZ],
          ] as const).map(([axis, value, setCoordinate]) => (
            <label key={axis} className="block min-w-0 space-y-1">
              <span className="text-[9px] text-foreground/50">Position {axis}</span>
              <input aria-label={`Position ${axis} (Scene units)`}
                type="number"
                step="0.1"
                {...numberDisplay(axis, value)}
                disabled={disabled || updating || deleting}
                onChange={event => setCoordinate(event.target.value)}
                className="h-7 w-full rounded border border-foreground/10 bg-foreground/5 px-1.5 text-[11px] text-foreground outline-none focus:border-foreground/30 disabled:opacity-50"
              />
            </label>
          ))}
        </div>
        <div className="grid grid-cols-2 items-end gap-1.5">
          <div className="min-w-0 space-y-1">
            <div className="flex min-h-6 items-center">
              <label htmlFor={scaleId} className="text-[9px] text-foreground/50">Scale (Project Multiplier)</label>
              <ModelFieldHelp label="Scale">1 is the original size. Scale changes this Project instance’s appearance. The Library Character and physics capsule keep their existing size.</ModelFieldHelp>
            </div>
            <input id={scaleId} type="number" min={0.01} max={1000} step="0.01" {...numberDisplay('scale', scale)} aria-invalid={!scaleValid}
              disabled={disabled || updating || deleting} onChange={event => setScale(event.target.value)}
              className="h-7 w-full rounded border border-foreground/10 bg-foreground/5 px-1.5 text-[11px] text-foreground outline-none focus:border-foreground/30 disabled:opacity-50" />
          </div>
          <label className="block min-w-0 space-y-1">
            <span className="flex min-h-6 items-center text-[9px] text-foreground/50">Facing / Y Rotation (°)</span>
            <input type="number" min={-360} max={360} step="1" {...numberDisplay('rotation', rotation)}
              disabled={disabled || updating || deleting} onChange={event => setRotation(event.target.value)}
              className="h-7 w-full rounded border border-foreground/10 bg-foreground/5 px-1.5 text-[11px] text-foreground outline-none focus:border-foreground/30 disabled:opacity-50" />
          </label>
        </div>
        {!scaleValid && <p role="alert" className="text-[9px] text-red-600 dark:text-red-300">Enter a scale from 0.01 to 1000.</p>}
      </DetailsCardSection>
      {movable && <DetailsCardSection title="Character Physics" className="order-6 text-[11px] text-foreground/70" help={<>
        <p>Mass is measured in kg, speeds and jump velocity in {speedUnit}, and ground clearance in {distanceUnit}.</p>
        {calibrationValid && <p className="mt-1">
          Loaded-model capsule radius {(CHARACTER_CAPSULE_RADIUS * metersPerSceneUnit!).toFixed(4)} m and height {((2 * CHARACTER_CAPSULE_HALF_HEIGHT + 2 * CHARACTER_CAPSULE_RADIUS) * metersPerSceneUnit!).toFixed(4)} m. An unavailable model uses a shorter capsule. World gravity is {(9.81 * metersPerSceneUnit!).toFixed(4)} m/s². The controller increases gravity while falling.
        </p>}
      </>}>
        <p>{physicsUnit === null ? 'Legacy Scene Units' : 'Physical Units (Metres and Seconds)'}</p>
        {physicsUnit === null && <div className="flex items-center">
          <button type="button" disabled={!calibrationValid || !physicsValid || disabled || updating || deleting}
          className="rounded border border-foreground/15 px-2 py-1 hover:bg-foreground/10 disabled:opacity-40"
          onClick={() => {
            try {
              const converted = convertCharacterPhysicsToMetres(physicsValues, metersPerSceneUnit!);
              if ('version' in converted) {
                setPhysicsUnit(converted.metresPerSceneUnit);
                setPhysics(Object.fromEntries(Object.entries(converted.values).map(([key, value]) => [key, String(value)])));
                setPhysicsError('');
              }
            } catch (error) { setPhysicsError(error instanceof Error ? error.message : 'Unable to convert settings.'); }
          }}>Convert to Physical Units</button>
          <ModelFieldHelp label="Convert to Physical Units">Conversion preserves current motion and size. Save Character to keep the converted settings. Visual scale is separate.</ModelFieldHelp>
        </div>}
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(CHARACTER_PHYSICS_FIELDS).map(([key, field]) => {
            const label = { mass: 'Mass', walkSpeed: 'Walk Speed', runSpeed: 'Run Speed', jumpSpeed: 'Jump Velocity', clearance: 'Ground Clearance' }[key as keyof CharacterPhysics];
            const unit = key === 'mass' ? 'kg' : key === 'clearance' ? distanceUnit : speedUnit;
            return <label key={key} className="min-w-0">
              {key === 'mass' ? 'Mass (kg)' : label}
              <input className="w-full rounded bg-foreground/5 p-1" type="number" aria-label={`${label} (${unit})`}
                min={field.min * fieldFactor(key)} max={field.max * fieldFactor(key)} step="any"
                {...numberDisplay(key, physics[key])} disabled={disabled || updating || deleting}
                onChange={event => setPhysics(values => ({ ...values, [key]: event.target.value }))} />
            </label>;
          })}
        </div>
        {physicsError && <p role="alert" className="text-red-800 dark:text-red-300">{physicsError}</p>}
        {initialPhysicsIssue && <p role="alert" className="text-red-800 dark:text-red-300">{initialPhysicsIssue} Saved settings have been retained.</p>}
        {!physicsValid && <p className="text-red-800 dark:text-red-300">Check physics values.</p>}
      </DetailsCardSection>}
    </div>
  );
}
