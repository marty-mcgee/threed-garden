'use client';

import { MapPin } from 'lucide-react';
import { previewCalibration, type CalibrationDraft } from './project-editor-draft';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

const coordinates = [
  {
    key: 'LocalX',
    label: 'Local X',
    step: '0.001',
  },
  {
    key: 'LocalZ',
    label: 'Local Z',
    step: '0.001',
  },
  {
    key: 'Latitude',
    label: 'Latitude',
    step: '0.0000001',
  },
  {
    key: 'Longitude',
    label: 'Longitude',
    step: '0.0000001',
  },
] as const;

type Field = `point${'A' | 'B'}${typeof coordinates[number]['key']}`;

export function ProjectCalibrationPoints({ value, disabled, onChange }: {
  value: Record<Field, string>;
  disabled: boolean;
  onChange: (field: Field, value: string) => void;
}) {
  return <>
    <p className="text-xs text-muted-foreground">
      Choose two distinct points on the plan. For each, match its local X and Z to the GPS coordinates of the same spot.
    </p>
    {(['A', 'B'] as const).map(point => (
      <fieldset key={point} className="min-w-0 border-t pt-1" disabled={disabled}>
        <legend className="pr-2">Point {point}</legend>
        <div className="project-calibration-points grid grid-cols-2 gap-2">
          {coordinates.map(({ key, label, step }) => {
            const field = `point${point}${key}` as const;
            return (
              <div key={field} className="min-w-0 space-y-1">
                <Label htmlFor={`calibration-${field}`} className="text-xs">
                  <span className="sr-only">Point {point} </span>{label}
                </Label>
                <Input id={`calibration-${field}`} type="number" step={step} value={value[field]}
                  onChange={event => onChange(field, event.target.value)} />
              </div>
            );
          })}
        </div>
      </fieldset>
    ))}
  </>;
}

export function ProjectCalibration({ value, altitude, disabled, onChange, changed }: {
  value: CalibrationDraft;
  altitude: string;
  disabled: boolean;
  changed: boolean;
  onChange: (draft: CalibrationDraft) => void;
}) {
  let preview;
  let error;
  try {
    preview = previewCalibration(value, altitude);
  } catch (cause) {
    if (changed && cause instanceof Error) error = cause.message;
  }
  return <details className="rounded-lg border">
    <summary className="cursor-pointer px-3 py-2 text-sm font-semibold">
      <MapPin aria-hidden="true" className="mr-2 inline size-4 text-amber-600 dark:text-amber-400" />
      Project Coordinate Calibration
    </summary>
    <div className="space-y-2 px-3 pb-3 text-xs">
      <ProjectCalibrationPoints value={value} disabled={disabled}
        onChange={(field, text) => onChange({
          ...value,
          [field]: text,
        })} />
      <p className="text-xs text-muted-foreground">Saving the Project updates marker GPS coordinates and keeps local positions fixed.</p>
      {error && <p className="text-xs text-destructive">{error}</p>}
      {preview && <div className="grid grid-cols-2 gap-1 rounded bg-muted/40 p-2 text-xs text-muted-foreground">
        <strong className="col-span-2">{changed ? 'Calibration preview' : 'Saved calibration'}</strong>
        <span>Scale {preview.metersPerSceneUnit.toFixed(6)} m/unit</span>
        <span>Heading {preview.headingDegrees.toFixed(3)}°</span>
        <span>Local span {preview.diagnostics.localDistanceUnits.toFixed(3)} units</span>
        <span>GPS span {preview.diagnostics.geographicDistanceMeters.toFixed(3)} m</span>
        <span className="col-span-2">Endpoint residual {preview.diagnostics.referenceErrorMeters.toFixed(4)} m</span>
      </div>}
    </div>
  </details>;
}
