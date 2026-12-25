'use client';

import { Input } from '@/components/ui/input';

interface FieldProps {
  id?: string;
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

/** Hosts supply the allowed Beds. An unavailable saved assignment must stay visible. */
export function PlantingBedField({ beds, label, emptyLabel, savedId, id, value, disabled, onChange }: FieldProps & {
  beds: readonly {
    id: number;
    name?: string | null;
    bedId?: string;
  }[];
  label: string;
  emptyLabel: string;
  savedId?: number | null;
}) {
  return (
    <label className="block min-w-0 space-y-1 text-xs">
      <span className="block text-muted-foreground">{label}</span>
      <select id={id} className="h-8 w-full min-w-0 max-w-full rounded-md border bg-background px-2 text-xs disabled:opacity-50"
        value={value} onChange={event => onChange(event.target.value)} disabled={disabled}>
        <option value="">{emptyLabel}</option>
        {savedId != null && !beds.some(bed => bed.id === savedId) && (
          <option value={savedId}>Unavailable Bed #{savedId}</option>
        )}
        {beds.map(bed => (
          <option key={bed.id} value={bed.id}>
            {bed.name || `Bed #${bed.id}`}{bed.bedId && ` (${bed.bedId})`}
          </option>
        ))}
      </select>
    </label>
  );
}

export function PlantSpacingField({ id, value, disabled, onChange, recommended }: FieldProps & {
  recommended?: number | null;
}) {
  return (
    <div className="min-w-0 space-y-1 text-xs">
      <label className="block space-y-1">
        <span className="block text-muted-foreground">Spacing (in)</span>
        <Input id={id} type="number" min="0" step="1" className="h-8 min-w-0 text-xs"
          value={value} disabled={disabled} onChange={event => onChange(event.target.value)} />
      </label>
      {recommended != null && recommended > 0 && String(recommended) !== value && (
        <button type="button" className="text-left underline underline-offset-2 disabled:opacity-50" disabled={disabled}
          onClick={() => onChange(String(recommended))}>
          Use {recommended} in
        </button>
      )}
    </div>
  );
}
