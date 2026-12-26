import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Revision } from '@/libraries/services/threed/design/estimate-contract';
import { calculateEstimate, dollars, type EstimateReport } from '@/libraries/services/threed/design/material-estimate';
import { printEstimate } from './print-estimate';

type Props = {
  title: string;
  report: EstimateReport;
  current?: Revision;
  revisions: Revision[];
};

function describe(line?: EstimateReport['lines'][number]) {
  if (!line) return 'Absent';
  const { rule, order, amount } = line;
  return [
    rule.material,
    order === null ? 'Review quantity' : Number(order.toFixed(6)) + ' ' + rule.purchaseUnit,
    rule.price ? '$' + rule.price + ' per ' + rule.purchaseUnit : 'Unpriced',
    amount === null ? 'Incomplete' : dollars(amount),
  ].join(' · ');
}

export function EstimateReportTools({ title, report, current, revisions }: Props) {
  const [baseline, setBaseline] = useState('');
  const [brand, setBrand] = useState('');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [error, setError] = useState('');
  const previous = current && revisions.find(item => item !== current && item.date === baseline);
  const before = previous && calculateEstimate(previous, [], previous.quantities);
  const comparison: string[] = [];
  if (previous && before && current) {
    const oldLines = new Map(before.lines.map(line => [line.rule.id, line]));
    const newLines = new Map(report.lines.map(line => [line.rule.id, line]));
    comparison.push(previous.name + ' → ' + current.name);
    for (const id of new Set([...oldLines.keys(), ...newLines.keys()])) {
      const left = oldLines.get(id);
      const right = newLines.get(id);
      const status = !left ? 'Added' : !right ? 'Removed' : 'Item';
      comparison.push(status + ' · ' + describe(left) + ' → ' + describe(right));
    }
    for (const key of Object.keys(report.totals) as (keyof EstimateReport['totals'])[]) {
      const a = before.totals[key];
      const b = report.totals[key];
      comparison.push(key + ' · ' + dollars(a) + ' → ' + dollars(b) + ' · Change ' + dollars(b - a));
    }
  }
  return <details className="mb-3 rounded-lg border p-3 text-xs">
    <summary className="cursor-pointer font-semibold">PDF report &amp; revision comparison</summary>
    <div className="mt-3 grid gap-3">
      {current && revisions.length > 1 ? <label>Compare from
        <select className="block w-full rounded border bg-background p-2" value={previous?.date ?? ''} onChange={event => setBaseline(event.target.value)}>
          <option value="">No comparison</option>
          {revisions.map((entry, index) => entry !== current && <option key={entry.date} value={entry.date}>{index + 1}. {entry.name} · {entry.date.slice(0, 10)}</option>)}
        </select>
      </label> : <p>Capture two revisions and select one above to compare their orders, prices and totals.</p>}
      {comparison.length > 0 && <ol className="max-h-64 divide-y overflow-y-auto tabular-nums">
        {comparison.map((text, index) => <li key={index} className="break-words py-2">{text}</li>)}
      </ol>}
      <label>Company or designer<Input value={brand} maxLength={100} onChange={event => setBrand(event.target.value)} /></label>
      <label>Assumptions and exclusions<textarea className="block w-full rounded border bg-background p-2" rows={3}
        maxLength={3000} value={notes} onChange={event => setNotes(event.target.value)} /></label>
      <label>Project images · up to four PNG or JPEG files, 5 MB each
        <Input type="file" multiple accept="image/png,image/jpeg" onChange={event => {
          const selected = Array.from(event.target.files ?? []);
          const invalid = selected.length > 4 || selected.some(file => !['image/jpeg', 'image/png'].includes(file.type) || file.size > 5000000);
          setError(invalid ? 'Check the image count, type and size.' : '');
          if (invalid) event.target.value = '';
          setPhotos(invalid ? [] : selected);
        }} />
      </label>
      <p>These details stay in this dialog. Select Save as PDF in the print window.</p>
      {error && <p role="alert">{error}</p>}
      <Button size="sm" disabled={!report.lines.length} onClick={() => {
        setError('');
        void printEstimate(title, report, {
          brand,
          notes,
          photos,
          comparison,
        }).catch(() => setError('Report unavailable. Check the images and try again.'));
      }}>Print / Save as PDF</Button>
    </div>
  </details>;
}
