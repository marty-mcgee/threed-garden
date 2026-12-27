'use client';

import { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import type { DesignDocument } from '@/libraries/services/threed/design/document';
import {
  bases,
  costFields,
  emptyEstimate,
  parseCatalog,
  parseEstimate,
  type Basis,
  type MaterialRule,
  type Product,
  type ProjectEstimate,
} from '@/libraries/services/threed/design/estimate-contract';
import {
  assemblies,
  buildAssembly,
  calculateEstimate,
  comparableOffer,
  dollars,
  eligibleSources,
  estimateCsv,
  landscapePresets,
  landscapeRules,
  measureEstimate,
  newRule,
  unit,
} from '@/libraries/services/threed/design/material-estimate';
import { printEstimate } from './print-estimate';
import { EstimateReview } from './EstimateReview';
import { MaterialLibrary } from './MaterialLibrary';
import { CostDashboard, type InspectMaterial } from './CostDashboard';
import { EstimateReportTools } from './EstimateReportTools';

type Props = {
  projectId?: number;
  name: string;
  design: DesignDocument;
  units: Product['units'];
  estimate?: ProjectEstimate;
  onChange: (value: ProjectEstimate) => void;
  onClose: () => void;
  onInspect: InspectMaterial;
  onResolve?: (keep: boolean) => void;
};

const selectStyle = 'block h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm';
const amount = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 6 });
const costLabels = {
  labor: 'Labor ($)',
  equipment: 'Equipment ($)',
  delivery: 'Delivery ($)',
  tax: 'Materials tax (%)',
  overhead: 'Overhead (%)',
  contingency: 'Contingency (%)',
};
function download(filename: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function EstimateDialog({ projectId, name, design, units, estimate, onChange, onClose, onInspect, onResolve }: Props) {
  const [library, setLibrary] = useState(false);
  const [garden, setGarden] = useState<keyof typeof landscapePresets>('Soil');
  const [surfaces, setSurfaces] = useState<string[]>([]);
  const draft = estimate ?? emptyEstimate();
  const rows = useMemo(() => measureEstimate(design), [design]);
  const [active, setActive] = useState('');
  const [review, setReview] = useState(false);
  const [revision, setRevision] = useState('');
  const [revisionName, setRevisionName] = useState('');
  const [error, setError] = useState('');
  const [catalog, setCatalog] = useState<Product[]>([]);
  const [filter, setFilter] = useState('');
  const [assembly, setAssembly] = useState<keyof typeof assemblies>(() => design.walls.some(wall => !wall.railing)
    ? 'Exterior wall' : design.roofs.length ? 'Roof covering' : 'Finished floor');
  const frozen = draft.revisions.find(item => item.date === revision);
  const report = calculateEstimate(frozen ?? draft, frozen ? [] : rows, frozen?.quantities);
  const line = report.lines.find(item => item.rule.id === active);
  const rule = line?.rule;
  const landscape = rule?.basis.startsWith('Landscape ');
  const footprints = rows.find(row => row.label === 'Landscape count')?.sources ?? [];
  const chosen = footprints.filter(source => surfaces.includes(source.id)).map(source => source.id);
  const title = name + ' · ' + (frozen ? frozen.name + ' · ' + frozen.date.slice(0, 10) : 'Current estimate');
  const choices = rule ? eligibleSources(rows, rule) : [];
  const offers = rule ? catalog.filter(item => comparableOffer(rule, item)) : [];
  const products = useMemo(() => catalog.filter(item => [item.region, item.supplier, item.sku, item.material]
    .join(' ').toLowerCase().includes(filter.trim().toLowerCase())), [catalog, filter]);
  function change(patch: Partial<ProjectEstimate>) {
    try {
      const next = { ...draft, ...patch };
      parseEstimate(next);
      onChange(next);
      setError('');
      return true;
    } catch (reason) {
      setError((reason as Error).message);
      return false;
    }
  }
  function update(patch: Partial<MaterialRule>) {
    change({ rules: draft.rules.map(item => item.id === active ? { ...item, ...patch } : item) });
  }
  function add(rules: MaterialRule[]) {
    if (change({ rules: [...draft.rules, ...rules] })) {
      setActive(rules[0].id);
      setReview(false);
      setLibrary(false);
    }
  }
  function recordRevision() {
    if (!report.valid || frozen || !revisionName.trim()) return;
    const entry = {
      date: new Date().toISOString(),
      name: revisionName.trim(),
      quantities: report.lines.map(item => item.measured),
      rules: report.lines.map(item => ({
        ...item.rule,
        sources: item.sources.map(source => source.id),
      })),
      costs: draft.costs,
    };
    if (change({ revisions: [...draft.revisions, entry] })) {
      setRevisionName('');
      setRevision(entry.date);
    }
  }

  if (library) return <Dialog open>
    <DialogContent showCloseButton={false} layerClassName="z-[1200]" className="flex max-h-[90dvh] flex-col gap-3 overflow-hidden p-4 sm:max-w-3xl">
      <MaterialLibrary projectId={projectId} rows={rows} rules={draft.rules} units={units} levels={design.levels}
        error={error} onAdd={add} onBack={() => {
          setError('');
          setLibrary(false);
        }} />
    </DialogContent>
  </Dialog>;
  return <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
    <DialogContent layerClassName="z-[1200]" className="flex max-h-[90dvh] flex-col gap-3 overflow-hidden p-4 sm:max-w-5xl">
      {review ? <EstimateReview design={design} rows={rows} rules={draft.rules} units={units} error={error}
        onAdd={add} onCancel={() => {
          setReview(false);
          setError('');
        }} /> : <>
      <DialogHeader className="pr-8 text-left">
        <DialogTitle>Materials &amp; Estimates</DialogTitle>
        <DialogDescription className="break-words">{name} · USD · Close and use Save Project to keep changes and revisions.</DialogDescription>
        <a className="text-sm underline" href="/learn?search=estimate#learn-guides-title" target="_blank" rel="noopener noreferrer">
          Find estimate Guides in Learn (new tab)
        </a>
      </DialogHeader>
      <div className="flex flex-wrap items-end gap-2 border-b pb-3 text-xs">
        <label className="min-w-0 flex-1 basis-44">Estimate
          <select className={selectStyle} value={revision} onChange={event => {
            setRevision(event.target.value);
            setActive('');
            setError('');
          }}>
            <option value="">Current Design</option>
            {draft.revisions.map((entry, index) => <option key={entry.date} value={entry.date}>{index + 1}. {entry.name} · {entry.date.slice(0, 10)}</option>)}
          </select>
        </label>
        <Button size="sm" variant="outline" disabled={!report.lines.length} onClick={() => download('materials-estimate.csv', estimateCsv(title, report), 'text/csv;charset=utf-8')}>Export CSV</Button>
        <Button size="sm" variant="outline" disabled={!report.lines.length} onClick={() => printEstimate(title, report)}>Print</Button>
        <div className="min-w-0 break-words text-right">
          {report.valid ? 'Assigned items and costs' : 'Incomplete · priced subtotal'}
          <div className="text-lg font-semibold tabular-nums">{dollars(report.totals.Total)}</div>
        </div>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="min-h-0 overflow-y-auto overscroll-contain pr-1 text-sm">
        {onResolve && <section className="mb-3 space-y-2 rounded-lg border border-amber-500 p-3">
          <p role="alert">The saved estimate changed while you had local edits. Choose which estimate to keep before Save Project.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => onResolve(true)}>Keep my estimate</Button>
            <Button size="sm" variant="outline" onClick={() => {
              if (!window.confirm('Discard your local estimate edits and use the saved estimate?')) return;
              setRevision('');
              setActive('');
              onResolve(false);
            }}>Use saved estimate</Button>
          </div>
        </section>}
        {!frozen && <CostDashboard report={report} rows={rows} units={units} onInspect={onInspect} />}
        {!frozen && <details className="mb-3 rounded-lg border p-3 text-xs">
          <summary className="cursor-pointer font-semibold">Garden &amp; Landscape</summary>
          <p className="my-2">Choose Design surfaces for this work. Volume uses surface thickness as depth. Each boundary counts in full, including shared edges. Count means one per selected surface.</p>
          <label>Landscape work
            <select className={selectStyle} value={garden} onChange={event => setGarden(event.target.value as keyof typeof landscapePresets)}>
              {Object.keys(landscapePresets).map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
          <ul className="my-2 max-h-44 overflow-y-auto">
            {footprints.map(source => <li key={source.id} className="break-words py-1">
              <label><input type="checkbox" checked={chosen.includes(source.id)} onChange={event => setSurfaces(event.target.checked
                ? [...chosen, source.id] : chosen.filter(id => id !== source.id))} /> {source.name} · {source.id} · {design.levels.find(level => level.id === source.level)?.name}</label>
            </li>)}
          </ul>
          {!footprints.length && <p>Draw a Floor, Deck, Patio or Driveway to define a footprint.</p>}
          {garden === 'Planting' && <p>Enter the area per plant as coverage.</p>}
          {garden === 'FarmBot installation' && <p>Materials only. Confirm kit count and support lengths against the installation plan.</p>}
          <p className="mb-2">{landscapePresets[garden].map(([name, basis]) => name + ' · ' + basis).join(' / ')}</p>
          <Button size="sm" disabled={!chosen.length || !!onResolve} onClick={() => {
            add(landscapeRules(garden, chosen, units));
          }}>Add landscape items</Button>
        </details>}
        <EstimateReportTools projectId={projectId} title={title} report={report} current={frozen} revisions={draft.revisions} />
        {frozen ? <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p>Read-only revision · {new Date(frozen.date).toLocaleString()}</p>
          <Button variant="outline" size="sm" onClick={() => {
            if (window.confirm('Remove this revision from the Project draft?')) {
              change({ revisions: draft.revisions.filter(item => item !== frozen) });
              setRevision('');
              setActive('');
            }
          }}>Remove revision</Button>
        </div> : <div className="mb-4 flex flex-wrap items-end gap-2">
          <Button size="sm" disabled={!rows.length || !!onResolve} onClick={() => {
            setError('');
            setReview(true);
          }}>Generate Estimate</Button>
          <Button size="sm" variant="outline" onClick={() => {
            setError('');
            setLibrary(true);
          }}>Material Library</Button>
          <Button size="sm" variant="outline" disabled={!rows.length} onClick={() => add([newRule(rows[0].label as Basis, units)])}>Add material</Button>
          <label className="text-xs">Assembly
            <select className={selectStyle} value={assembly} onChange={event => setAssembly(event.target.value as keyof typeof assemblies)}>
              {Object.keys(assemblies).map(key => <option key={key}>{key}</option>)}
            </select>
          </label>
          <Button variant="outline" size="sm" disabled={!rows.length} onClick={() => {
            const items = buildAssembly(assembly, units);
            if (!rows.some(row => row.label === items[0].basis)) {
              setError('Draw matching geometry first. This assembly needs ' + items[0].basis + '.');
              return;
            }
            add(items);
          }}>Add assembly</Button>
          <p className="w-full text-xs text-muted-foreground">Assemblies start with every matching object. For exterior or interior work, select the relevant walls and apply the selection to the assembly.</p>
          <details className="w-full rounded-md border p-2">
            <summary className="cursor-pointer font-medium">Supplier catalog · {catalog.length} products</summary>
            <p className="my-2 text-xs text-muted-foreground">Import a regional USD price list. Only products added to the estimate are saved. Importing a file never changes existing prices.</p>
            <div className="flex flex-wrap items-center gap-2">
              <a className="underline" href="/templates/materials-catalog.json" download>Download JSON template</a>
              <Input type="file" className="max-w-xs" accept=".json" aria-label="Import supplier catalog" onChange={async event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file) return;
                try {
                  if (file.size > 1048576) throw new Error('Use a catalog under 1 MiB.');
                  setCatalog(parseCatalog(JSON.parse(await file.text())));
                  setFilter('');
                  setError('');
                } catch (reason) { setError(reason instanceof SyntaxError ? 'Check the catalog JSON format.' : (reason as Error).message); }
              }} />
            </div>
            {catalog.length > 0 && <>
              <Input className="my-2" aria-label="Filter products" placeholder="Region, supplier, material or SKU" value={filter} onChange={event => setFilter(event.target.value)} />
              <div className="max-h-44 overflow-y-auto">
                {!products.length && <p>No matching products.</p>}
                {products.map((item, index) => <button key={index} className="block w-full break-words p-2 text-left hover:bg-muted" onClick={() => add([{
                  ...newRule(item.basis, item.units),
                  ...item,
                }])}>+ {item.material} · {item.supplier} · {item.region} · {item.sku} · $ {item.price}/{item.purchaseUnit} · {item.coverage} {unit(item.basis, item.units)}</button>)}
              </div>
            </>}
          </details>
        </div>}
        <div className="grid min-w-0 gap-4 md:grid-cols-2">
          <div className="min-w-0 space-y-3 md:sticky md:top-0 md:max-h-[62dvh] md:self-start md:overflow-y-auto">
            <h3 className="font-semibold">Materials · {report.lines.length}</h3>
            {!report.lines.length && <p className="rounded-lg bg-muted p-4">{rows.length ? 'Add a material or an assembly. Choose the objects each material covers and enter its price.' : 'Draw a wall, floor or roof in Design to start measuring.'}</p>}
            <div className="max-h-[28dvh] overflow-y-auto">
              {report.lines.map(item => <button key={item.rule.id} aria-pressed={item.rule.id === active} onClick={() => setActive(item.rule.id)}
                className="block w-full rounded-md border border-transparent p-2 text-left hover:bg-muted aria-pressed:border-primary aria-pressed:bg-muted">
                <span className="flex flex-wrap justify-between gap-1 font-medium">
                  <span className="min-w-0 break-words">{item.rule.material || 'Unnamed material'}</span>
                  <span className="tabular-nums">{item.amount === null ? 'Unpriced' : dollars(item.amount)}</span>
                </span>
                <span className="block break-words text-xs text-muted-foreground">
                  {item.rule.assembly && item.rule.assembly + ' · '}{item.rule.basis} · {item.order === null ? 'Review' : amount(item.order) + ' ' + item.rule.purchaseUnit}
                </span>
                {item.problems.length > 0 && <span className="text-xs text-amber-800 dark:text-amber-300">{item.problems.join(' · ')}</span>}
              </button>)}
            </div>
            {report.unassigned.size > 0 && <details>
              <summary className="cursor-pointer text-xs">{report.unassigned.size} objects without assignments</summary>
              <ul className="max-h-36 overflow-y-auto text-xs">{Array.from(report.unassigned, ([id, label]) => <li className="break-words" key={id}>{label} · {id}</li>)}</ul>
            </details>}
            <div className="space-y-1 rounded-lg border p-3 tabular-nums">
              {Object.entries(report.totals).map(([label, cents]) => <div key={label} className={'flex flex-wrap justify-between gap-1 ' + (label === 'Total' ? 'border-t pt-2 font-semibold' : '')}>
                <span>{!report.valid && label === 'Total' ? 'Priced subtotal' : label}</span><span>{dollars(cents)}</span>
              </div>)}
            </div>
          </div>
          <div className="min-w-0 space-y-3">
            {rule && line && <section className="space-y-3 rounded-lg border p-3">
              <h3 className="break-words font-semibold">{rule.material || 'Material details'}</h3>
              <fieldset disabled={!!frozen} className="grid min-w-0 grid-cols-2 gap-2 text-xs">
                {(['material', 'assembly'] as const).map(key => <label key={key}>{key === 'material' ? 'Material' : 'Assembly'}
                  <Input maxLength={96} value={rule[key]} onChange={event => update({ [key]: event.target.value })} />
                </label>)}
                <label className="col-span-2">Measurement
                  <select className={selectStyle} value={rule.basis} onChange={event => {
                    if ((rule.price || rule.sources.length || rule.sku) && !window.confirm('Changing this measurement resets the assignment, purchase settings and price. Continue?')) return;
                    const basis = event.target.value as Basis;
                    update({
                      ...newRule(basis, rule.units, rule.material),
                      id: rule.id,
                      assembly: rule.assembly,
                    });
                  }}>
                    {bases.map(key => <option key={key} value={key} disabled={!rows.some(row => row.label === key)}>{key}</option>)}
                  </select>
                </label>
                <label>Level
                  <select className={selectStyle} value={rule.level} onChange={event => update({
                    level: event.target.value,
                    sources: [],
                  })}>
                    <option value="">All levels</option>
                    {rule.level && !design.levels.some(level => level.id === rule.level) && <option value={rule.level}>{rule.level} · missing</option>}
                    {design.levels.map(level => <option key={level.id} value={level.id}>{level.name}</option>)}
                  </select>
                </label>
                <label>Coverage units
                  <select className={selectStyle} value={rule.units} onChange={event => {
                    const units = event.target.value as Product['units'];
                    update({
                      units,
                      coverage: unit(rule.basis, units) === 'each' ? rule.coverage : '',
                    });
                  }}>
                    <option value="imperial">Imperial</option>
                    <option value="metric">Metric</option>
                  </select>
                </label>
                <label>Purchase unit<Input maxLength={32} value={rule.purchaseUnit} onChange={event => update({ purchaseUnit: event.target.value })} /></label>
                {(['coverage', 'layers', 'waste', 'price'] as const).map(key => <label key={key}>
                  {key === 'coverage' ? 'Coverage (' + unit(rule.basis, rule.units) + '/unit)' : key === 'price' ? 'Unit price ($)' : key === 'layers' ? 'Layers' : 'Waste (%)'}
                  <Input inputMode="decimal" value={rule[key]} onChange={event => update({ [key]: event.target.value })} />
                </label>)}
                <label className="flex items-center gap-2"><input type="checkbox" checked={rule.whole} onChange={event => update({ whole: event.target.checked })} />Round up to whole units</label>
                {(['supplier', 'region', 'sku'] as const).map(key => <label key={key}>{key === 'sku' ? 'SKU' : key === 'supplier' ? 'Supplier' : 'Region'}
                  <Input maxLength={96} value={rule[key]} onChange={event => update({ [key]: event.target.value })} />
                </label>)}
              </fieldset>
              {!frozen && offers.length > 0 && <div className="space-y-1 text-xs">
                <p>Compare regional prices · {rule.supplier} · {rule.sku}</p>
                {offers.map(item => <Button size="sm" variant="outline" key={item.region}
                  disabled={rule.price === item.price && rule.region === item.region}
                  className="mr-1 h-auto max-w-full whitespace-normal break-all"
                  onClick={() => update({
                    region: item.region,
                    price: item.price,
                  })}>Use {item.region} · ${item.price}</Button>)}
              </div>}
              <p className="break-words rounded-md bg-muted p-2 text-xs">{amount(line.measured)} {unit(rule.basis, rule.units)} measured · {line.order !== null ? amount(line.order) + ' ' + rule.purchaseUnit + ' to order' : 'Review assignment'}</p>
              {frozen ? <p className="break-words text-xs">Source IDs · {rule.sources.join(', ')}</p> : <>
                <details>
                  <summary className="cursor-pointer text-xs font-medium">{rule.sources.length ? rule.sources.length + (rule.sources.length === 1 ? ' selected object' : ' selected objects') : landscape ? 'Select landscape surfaces' : 'All matching objects · ' + choices.length}</summary>
                  <p className="my-1 text-xs text-muted-foreground">{landscape ? 'Choose at least one surface.' : 'Choose specific objects to restrict this item. Clear the selection to include all matches, including future additions.'}</p>
                  {rule.sources.filter(id => !choices.some(source => source.id === id)).map(id =>
                    <p key={id} className="break-words text-xs text-destructive">Missing from scope · {id}</p>)}
                  {rule.sources.length > 0 && !landscape && <Button size="sm" variant="outline" onClick={() => update({ sources: [] })}>Use all matches</Button>}
                  <div className="max-h-48 overflow-y-auto">
                    {choices.map(source => <div key={source.id} className="flex items-center justify-between gap-2 border-b py-1 text-xs">
                      <label className="min-w-0 break-words"><input type="checkbox" checked={rule.sources.includes(source.id)}
                        onChange={event => update({ sources: event.target.checked ? [...rule.sources, source.id] : rule.sources.filter(id => id !== source.id) })} /> {source.name} · {source.id}</label>
                      <button className="underline" onClick={() => onInspect(source.id)}>Inspect</button>
                    </div>)}
                  </div>
                </details>
                {rule.assembly.trim() && draft.rules.some(item => item.id !== rule.id && item.assembly === rule.assembly && item.basis === rule.basis) &&
                  <Button size="sm" variant="outline" className="h-auto whitespace-normal" onClick={() => {
                    if (!window.confirm('Apply this level and object selection to all items with the same assembly name and measurement?')) return;
                    change({ rules: draft.rules.map(item => item.assembly === rule.assembly && item.basis === rule.basis ? {
                      ...item,
                      level: rule.level,
                      sources: rule.sources,
                    } : item) });
                  }}>Apply selection to assembly</Button>}
                <div className="flex flex-wrap justify-between gap-1">
                  <Button size="sm" variant="outline" onClick={() => add([{
                    ...rule,
                    id: crypto.randomUUID(),
                  }])}>Duplicate item</Button>
                  <Button size="sm" variant="outline" onClick={() => {
                    if (window.confirm('Remove this material from the draft?')) {
                      change({ rules: draft.rules.filter(item => item.id !== active) });
                      setActive('');
                    }
                  }}>Remove item</Button>
                </div>
              </>}
            </section>}
            <section className="space-y-2">
              <h3 className="font-semibold">Construction costs</h3>
              <fieldset disabled={!!frozen} className="grid min-w-0 grid-cols-2 gap-2 text-xs">
                {costFields.map(key => <label key={key}>{costLabels[key]}
                  <Input inputMode="decimal" value={(frozen ?? draft).costs[key]} onChange={event => change({ costs: {
                    ...draft.costs,
                    [key]: event.target.value,
                  } })} />
                </label>)}
              </fieldset>
              <p className="text-xs text-muted-foreground">Tax applies to materials. Overhead applies to direct costs including tax. Contingency includes overhead. Totals cover assigned items only.</p>
            </section>
          </div>
        </div>
        {!frozen && <div className="mt-4 flex flex-wrap items-end gap-2 border-t pt-3">
          <label className="min-w-0 flex-1 text-xs">Revision name<Input value={revisionName} maxLength={96} onChange={event => setRevisionName(event.target.value)} /></label>
          <Button size="sm" disabled={!report.valid || !revisionName.trim()} onClick={recordRevision}>Capture revision</Button>
          {!report.valid && <p className="w-full text-xs">Price all items and complete cost fields before capturing a revision.</p>}
        </div>}
      </div>
      </>}
    </DialogContent>
  </Dialog>;
}
