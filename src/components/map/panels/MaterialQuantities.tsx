import { useMemo, useState } from 'react';
import type { DesignDocument } from '@/libraries/services/threed/design/document';
import { formatQuantity, materialQuantities } from '@/libraries/services/threed/design/material-quantities';

type Props = {
  document: DesignDocument;
  units: 'imperial' | 'metric';
};

export function MaterialQuantities({ document, units }: Props) {
  const [open, setOpen] = useState(false);
  const [level, setLevel] = useState('');
  const selected = document.levels.find(item => item.id === level)?.id;
  const rows = useMemo(() => open ? materialQuantities(document, selected) : [], [document, selected, open]);
  return (
    <details className="rounded-lg border border-border bg-card p-2 text-xs" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer rounded px-1 py-1 font-semibold hover:bg-muted">Material Quantities</summary>
      {open && <div className="mt-2 space-y-2">
        <label className="block">
          Scope
          <select className="mt-1 block w-full rounded border border-border bg-background p-1.5"
            value={selected ?? ''} onChange={event => setLevel(event.target.value)}>
            <option value="">Entire Project</option>
            {document.levels.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </label>
        <p className="text-muted-foreground">Includes hidden Design objects regardless of search. Expand a row to see its sources.</p>
        {!rows.length && <p>No Design quantities in this scope.</p>}
        <div className="divide-y divide-border tabular-nums">
          {rows.map(row => (
            <details key={row.label}>
              <summary className="cursor-pointer py-1.5 hover:bg-muted">
                <span className="float-right ml-1 font-semibold">{formatQuantity(row.total, row.dimension, units)}</span>
                {row.label}
              </summary>
              <ul className="space-y-1 pb-2 pl-3 text-muted-foreground">
                {row.sources.map(source => (
                  <li key={source.id} className="flex justify-between gap-2">
                    <span className="min-w-0 break-words">{source.name}{source.name !== source.id && ' · ' + source.id}</span>
                    <span className="shrink-0">{formatQuantity(source.value, row.dimension, units)}</span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
        <p className="text-muted-foreground">Net areas exclude openings. Volumes use modeled thickness without joint or overlap corrections. Excludes catalog Models, waste and pricing.</p>
      </div>}
    </details>
  );
}
