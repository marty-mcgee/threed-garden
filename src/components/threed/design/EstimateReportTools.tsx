import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { Revision } from '@/libraries/services/threed/design/estimate-contract';
import { calculateEstimate, dollars, type EstimateReport } from '@/libraries/services/threed/design/material-estimate';
import { printEstimate } from './print-estimate';
import { previewProposal } from './client-preview';
import { usePresentationViews } from './PresentationViews';
import { ClientReviews } from './ClientReviews';

type Props = {
  projectId?: number;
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

export function EstimateReportTools({ projectId, title, report, current, revisions }: Props) {
  const views = usePresentationViews();
  const [baseline, setBaseline] = useState('');
  const [brand, setBrand] = useState('');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<File[]>([]);
  const [imageSelection, setImageSelection] = useState(0);
  const [error, setError] = useState('');
  const previous = current && revisions.find(item => item !== current && item.date === baseline);
  const before = previous && calculateEstimate(previous, [], previous.quantities);
  const pictures = [
    ...(views?.files ?? []).map((file, index) => ({
      file,
      label: 'Scene view ' + (index + 1),
      key: 'scene-' + views?.revision + '-' + index,
    })),
    ...photos.map((file, index) => ({
      file,
      label: 'Project image ' + (index + 1),
      key: 'photo-' + imageSelection + '-' + index,
    })),
  ];
  function choices(group: HTMLFieldSetElement) {
    const chosen = (name: string) => Boolean(group.querySelector('input[name="' + name + '"]:enabled:checked'));
    const materials = chosen('materials');
    const totals = chosen('totals');
    const selected = pictures.filter(({ key }) => chosen(key)).map(({ file, key }) => ({
      file,
      caption: group.querySelector<HTMLInputElement>('input[name="' + key + '-caption"]')?.value.trim() ?? '',
    }));
    if (!materials && !totals && !selected.length) {
      setError('Choose material names, estimate totals, captured views or Project images to preview.');
      return null;
    }
    setError('');
    return {
      materials,
      totals,
      brand: chosen('branding') ? brand : '',
      photos: selected,
    };
  }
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
          setImageSelection(value => value + 1);
        }} />
      </label>
      <p>Report settings are temporary. Print / Save as PDF includes the full report, regardless of presentation choices.</p>
      {current && <fieldset key={JSON.stringify([current.date, previous?.date])} className="grid gap-2 rounded border p-3">
        <legend className="px-1 font-semibold">Client presentation</legend>
        <p>Preview this revision{previous ? ' and the comparison above' : ''} in a separate tab. Choose what to display. Review image contents and material names for private details first.</p>
        <label><input type="checkbox" name="materials" /> Material names</label>
        <label><input type="checkbox" name="totals" disabled={!report.valid || Boolean(before && !before.valid)} /> Estimate totals</label>
        <label><input key={brand} type="checkbox" name="branding" disabled={!brand.trim()} /> Include company or designer</label>
        {pictures.map(({ key, label, file }) => <div key={key} className="grid gap-1">
          <label className="break-all"><input type="checkbox" name={key} aria-label={'Include ' + label} /> Include {label} · {file.name}</label>
          <Input aria-label={label + ' caption'} name={key + '-caption'} maxLength={140} placeholder="Optional client caption" />
        </div>)}
        <Button type="button" variant="outline" size="sm" onClick={event => {
          const group = event.currentTarget.closest('fieldset');
          const options = group && choices(group);
          if (options) void previewProposal(report, before, options).catch(() => setError('Preview unavailable. Allow a new tab and check your images.'));
        }}>Preview presentation</Button>
        <p>Only the preview tab is intended for viewing. No link is shared. Close the tab after presenting.</p>
        {projectId && <ClientReviews projectId={projectId} selected={current} baseline={previous} choices={choices} />}
      </fieldset>}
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
