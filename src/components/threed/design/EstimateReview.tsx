import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import type { DesignDocument } from '@/libraries/services/threed/design/document';
import type { MaterialRule, Product } from '@/libraries/services/threed/design/estimate-contract';
import { suggestedRule, suggestMaterials } from '@/libraries/services/threed/design/estimate-suggestions';
import type { Measurements } from '@/libraries/services/threed/design/material-estimate';
import { formatQuantity } from '@/libraries/services/threed/design/material-quantities';

type Props = {
  design: DesignDocument;
  rows: Measurements;
  rules: MaterialRule[];
  units: Product['units'];
  onAdd: (items: MaterialRule[]) => void;
  onCancel: () => void;
  error: string;
};

export function EstimateReview({ design, rows, rules, units, onAdd, onCancel, error }: Props) {
  const { groups, assigned } = useMemo(() => suggestMaterials(design, rows, rules), [design, rows, rules]);
  const [selection, setSelection] = useState(() => groups.map(group =>
    group.optional ? [] : group.sources.map(source => source.id)));
  const count = selection.filter(ids => ids.length).length;
  const over = rules.length + count > 200;
  function select(index: number, ids: string[]) {
    setSelection(current => current.map((value, i) => i === index ? ids : value));
  }
  return <>
    <DialogHeader className="pr-6 text-left">
      <DialogTitle>Review suggested materials</DialogTitle>
      <DialogDescription>Check each Level and expand materials to choose objects. Prices stay blank. Existing assignments are preserved.</DialogDescription>
    </DialogHeader>
    <div className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1 text-sm">
      {assigned > 0 && <p>Already assigned objects skipped · {assigned}</p>}
      {!groups.length && <p>No new measured objects to assign.</p>}
      {design.levels.map(level => {
        const items = groups.map((group, index) => {
          if (group.level !== level.id) return null;
          const ids = selection[index];
          const selected = new Set(ids);
          const total = group.sources.reduce((sum, item) => sum + (!ids.length || selected.has(item.id) ? item.value : 0), 0);
          return <div key={index} className="flex items-start gap-3 border-t py-2">
            <input type="checkbox" className="mt-1 size-4 shrink-0" aria-label={'Include ' + group.material + ' · ' + level.name + ' · ' + group.assembly}
              checked={ids.length > 0}
              ref={input => { if (input) input.indeterminate = ids.length > 0 && ids.length < group.sources.length; }}
              onChange={event => select(index, event.target.checked ? group.sources.map(item => item.id) : [])} />
            <details className="min-w-0 flex-1">
              <summary className="cursor-pointer break-words">
                <span className="font-medium">{group.material}</span> · {group.assembly || group.basis}
                <span className="block text-xs tabular-nums text-muted-foreground">
                  {ids.length ? ids.length + ' of ' + group.sources.length + ' selected' : 'Excluded · available'} · {formatQuantity(total, group.dimension, units)}
                  {group.layers === '2' && ' × 2 faces'}
                </span>
              </summary>
              <div className="mt-2 max-h-44 overflow-y-auto text-xs">
                {group.sources.map(source => <label key={source.id} className="block break-words py-1">
                  <input type="checkbox" checked={selected.has(source.id)} onChange={event =>
                    select(index, event.target.checked ? [...ids, source.id] : ids.filter(id => id !== source.id))} />
                  {' '}{source.name}{source.name !== source.id && ' · ' + source.id} · {formatQuantity(source.value, group.dimension, units)}
                </label>)}
              </div>
            </details>
          </div>;
        });
        return items.some(Boolean) && <section key={level.id} className="rounded-md border px-3">
          <h3 className="break-words py-2 font-semibold">{level.name}</h3>
          {Array.from(new Set(groups.filter(group => group.level === level.id && group.reason).map(group => group.reason)))
            .map(reason => <p key={reason} className="mb-2 text-xs text-muted-foreground">{reason}</p>)}
          {items}
        </section>;
      })}
    </div>
    {(error || over) && <p role="alert" className="text-sm text-destructive">{over ? 'Choose fewer materials. Estimates allow 200 items.' : error}</p>}
    <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
      <Button size="sm" variant="outline" onClick={onCancel}>Cancel</Button>
      <Button size="sm" disabled={!count || over} onClick={() => onAdd(groups.flatMap((group, i) =>
        selection[i].length ? [suggestedRule(group, units, selection[i])] : []))}>Add selected ({count})</Button>
    </div>
  </>;
}
