import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { METRES_PER_FOOT } from '@/libraries/services/threed/scene-units';
import { dollars, unit, type EstimateReport, type Measurements } from '@/libraries/services/threed/design/material-estimate';
import type { Product } from '@/libraries/services/threed/design/estimate-contract';

export type InspectMaterial = (id: string, view?: 'design' | '3d') => void;

type Props = {
  report: EstimateReport;
  rows: Measurements;
  units: Product['units'];
  onInspect: InspectMaterial;
};

export function CostDashboard({ report, rows, units, onInspect }: Props) {
  const [budget, setBudget] = useState('');
  const total = report.totals.Total;
  const validBudget = /^\d{1,12}(\.\d{1,2})?$/.test(budget);
  const balance = Math.round(Number(budget) * 100) - total;
  const area = (rows.find(row => row.label === 'Floor area')?.sources.reduce((sum, source) => sum + source.value, 0) ?? 0)
    / (units === 'metric' ? 1 : METRES_PER_FOOT ** 2);
  const groups = new Map<string, { cents: number; objects: Map<string, string>; incomplete: number }>();
  for (const line of report.lines) {
    const category = line.rule.assembly.trim() || line.rule.basis;
    const group = groups.get(category) ?? {
      cents: 0,
      objects: new Map<string, string>(),
      incomplete: 0,
    };
    group.cents += line.amount ?? 0;
    if (line.amount === null) group.incomplete++;
    for (const source of line.sources) group.objects.set(source.id, source.name);
    groups.set(category, group);
  }
  const categories = [...groups].sort((a, b) => b[1].cents - a[1].cents);
  function objects(items: Map<string, string>) {
    return <ul className="max-h-48 overflow-y-auto">
      {Array.from(items, ([id, name]) => <li key={id} className="flex items-center gap-3 border-t py-2">
        <span className="min-w-0 flex-1 break-words">{name} · {id}</span>
        <button className="underline" onClick={() => onInspect(id, 'design')}>Plan</button>
        <button className="underline" onClick={() => onInspect(id, '3d')}>Scene</button>
      </li>)}
    </ul>;
  }
  return <details className="mb-3 rounded-lg border bg-muted/20 p-3 text-xs tabular-nums">
    <summary className="cursor-pointer font-semibold">Cost Dashboard · {report.unassigned.size} unassigned · {report.lines.filter(line => line.amount === null).length} incomplete items</summary>
    <div className="my-3 grid gap-3 sm:grid-cols-3">
      <label>Budget ($) · this dialog only
        <Input inputMode="decimal" value={budget} maxLength={15} onChange={event => setBudget(event.target.value)} />
      </label>
      <div aria-live="polite">{report.valid ? 'Estimate' : 'Priced subtotal'} vs budget
        <p className="mt-1 text-base font-semibold">{!budget ? 'Enter a budget' : !validBudget ? 'Use dollars and cents' :
          !Number.isSafeInteger(total) ? 'Check amounts' : dollars(Math.abs(balance)) + (balance < 0 ? ' over' : ' remaining')}</p>
      </div>
      <div>{report.valid ? 'Estimate' : 'Priced subtotal'} / floor area
        <p className="mt-1 text-base font-semibold">{area > 0 ? dollars(Math.round(total / area)) + ' / ' + unit('Floor area', units) : 'No floor area'}</p>
        {area > 0 && <span>{area.toLocaleString('en-US')} {unit('Floor area', units)} across all levels</span>}
      </div>
    </div>
    {(!report.valid || report.unassigned.size > 0) && <p className="mb-2 text-muted-foreground">Only priced items and entered costs count. Review coverage before relying on these figures.</p>}
    <p className="font-medium">Materials by assembly or measurement · {dollars(report.totals.Materials)}</p>
    {categories.map(([name, group]) => <details key={name} className="my-2">
      <summary className="cursor-pointer break-words">
        <span className="font-medium">{name}</span> · {group.objects.size} {group.objects.size === 1 ? 'object' : 'objects'}{group.incomplete ? ' · ' + group.incomplete + ' incomplete' : ''}
        <span className="float-right ml-2 font-semibold">{dollars(group.cents)}</span>
        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
          <span className="block h-full rounded-full bg-emerald-600 dark:bg-emerald-400"
            style={{ width: (report.totals.Materials ? group.cents / report.totals.Materials * 100 : 0) + '%' }} />
        </span>
      </summary>
      {objects(group.objects)}
    </details>)}
    {report.unassigned.size > 0 && <details>
      <summary className="cursor-pointer font-medium">Review unassigned objects ({report.unassigned.size})</summary>
      {objects(report.unassigned)}
    </details>}
  </details>;
}
