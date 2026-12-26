'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { bases, type MaterialRule, type Product } from '@/libraries/services/threed/design/estimate-contract';
import { assemblies, buildAssembly, newRule, unit, type Measurements } from '@/libraries/services/threed/design/material-estimate';
import {
  copyLibraryEntry,
  libraryEntries,
  libraryMaterial,
  libraryTargets,
  parseLibraryEntry,
  type LibraryEntry,
  type LibraryMaterial,
  type SavedLibraryEntry,
} from '@/libraries/services/threed/design/material-library';
import type { DesignLevel } from '@/libraries/services/threed/design/document';

const url = '/api/threed/material-library';
const selectStyle = 'block h-9 w-full min-w-0 rounded-md border border-input bg-background px-2 text-sm';
const scopes = {
  mine: 'My Materials',
  shared: 'Shared With Me',
  public: 'Public Library',
};
type Scope = keyof typeof scopes;
export function PublicMaterialLibrary({ signedIn }: { signedIn: boolean }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant="outline" size="sm" className="w-full justify-start text-xs" onClick={() => setOpen(true)}>{signedIn ? 'Material Library' : 'Public Material Library'}</Button>
    {open && <Dialog open onOpenChange={setOpen}>
      <DialogContent layerClassName="z-[1200]" className="flex max-h-[90dvh] flex-col gap-3 overflow-hidden p-4 sm:max-w-3xl">
        <MaterialLibrary signedIn={signedIn} rows={[]} levels={[]} units="metric" rules={[]} onBack={() => setOpen(false)} />
      </DialogContent>
    </Dialog>}
  </>;
}
type Edit = {
  draft: LibraryEntry;
  saved?: SavedLibraryEntry;
};
type Props = {
  signedIn?: boolean;
  projectId?: number;
  rules: MaterialRule[];
  units: Product['units'];
  rows: Measurements;
  levels: DesignLevel[];
  onBack: () => void;
  onAdd?: (rules: MaterialRule[]) => void;
  error?: string;
};

async function request(path: string, init: RequestInit) {
  const response = await fetch(path, init);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Could not load the Material Library.');
  return result;
}

export function MaterialLibrary({ projectId, rows, levels, rules, units, onBack, onAdd, error, signedIn }: Props) {
  const canManage = !!onAdd || signedIn;
  const [scope, setScope] = useState<Scope>(onAdd ? 'mine' : 'public');
  const [search, setSearch] = useState('');
  const [pages, setPages] = useState<number[]>([]);
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ entries: SavedLibraryEntry[]; next: number | null }>();
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [edit, setEdit] = useState<Edit>();
  const [selection, setSelection] = useState<SavedLibraryEntry>();
  const [ids, setIds] = useState<string[]>([]);
  const [source, setSource] = useState('');
  const [visibility, setVisibility] = useState('private');
  const options = useMemo(() => libraryEntries(rules), [rules]);
  const targets = selection ? libraryTargets(selection, rows) : [];
  const before = pages.at(-1);
  const editing = !!edit || !!selection;
  useEffect(() => {
    if (editing) return;
    const controller = new AbortController();
    setResult(undefined);
    setMessage('');
    const timer = setTimeout(() => {
      const params = new URLSearchParams({
        scope,
        search,
      });
      if (before) params.set('before', String(before));
      request(url + '?' + params, {
        signal: controller.signal,
        cache: 'no-store',
      }).then(data => {
        if (!controller.signal.aborted) setResult(data);
      }).catch(reason => {
        if (!controller.signal.aborted) setMessage(reason.message);
      });
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [scope, search, before, refresh, editing]);

  function create() {
    if (source.startsWith('assembly:')) {
      const name = source.slice('assembly:'.length) as keyof typeof assemblies;
      start({
        name,
        kind: 'Assembly',
        items: buildAssembly(name, units).map(libraryMaterial),
      });
      return;
    }
    start(source !== '' && options[Number(source)] || {
      kind: 'Material',
      name: '',
      items: [libraryMaterial(newRule('Floor area', units))],
    });
  }

  function start(entry: LibraryEntry, saved?: SavedLibraryEntry) {
    setMessage('');
    setVisibility(saved?.isPublic ? 'public' : saved?.sharedProjectId ? String(saved.sharedProjectId) : 'private');
    setEdit({
      saved,
      draft: {
        name: entry.name,
        kind: entry.kind,
        items: entry.items,
      },
    });
  }
  function itemChange(index: number, patch: Partial<LibraryMaterial>) {
    if (!edit) return;
    setEdit({
      ...edit,
      draft: {
        ...edit.draft,
        items: edit.draft.items.map((item, i) => i === index ? { ...item, ...patch } : item),
      },
    });
  }
  async function persist(remove = false) {
    if (!edit || busy) return;
    const { saved, draft } = edit;
    if (remove && !window.confirm('Delete this Library entry? Existing Project copies will remain unchanged.')) return;
    setBusy(true);
    setMessage('');
    try {
      const ref = saved && {
        id: saved.id,
        revision: saved.revision,
      };
      const body = remove ? ref : {
        entry: parseLibraryEntry(draft),
        ...(saved && {
          ...ref,
          isPublic: visibility === 'public',
          sharedProjectId: visibility === 'private' || visibility === 'public' ? null : Number(visibility),
        }),
      };
      const response = await request(url, {
        method: remove ? 'DELETE' : saved ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!Number.isSafeInteger(response?.id) || (saved && response.id !== saved.id)
        || response.revision !== (saved ? saved.revision + (remove ? 0 : 1) : 1)) throw new Error('Library change could not be confirmed. Refresh before retrying.');
      setEdit(undefined);
      setScope('mine');
      setSearch('');
      setPages([]);
      setRefresh(value => value + 1);
    } catch (reason) {
      setMessage((reason as Error).message);
    } finally { setBusy(false); }
  }

  return <>
    <DialogHeader className="pr-7 text-left">
      <DialogTitle>Material Library</DialogTitle>
      <DialogDescription>{onAdd ? 'Library changes save independently. Adding a copy updates this Project draft only.' : canManage ? 'Manage your own Library or copy shared specifications. Open a Project you own to create an estimate.' : 'Browse published specifications. Prices and supplier details stay private.'}</DialogDescription>
    </DialogHeader>
    {(message || error) && <p role="alert" className="text-sm text-destructive">{message || error}</p>}
    <div key={edit ? 'edit' : selection ? 'selection' : 'list'} className="min-h-0 space-y-3 overflow-y-auto overscroll-contain pr-1 text-sm">
      {edit ? <fieldset disabled={busy} className="min-w-0 space-y-3">
        <label className="block">Library name<Input value={edit.draft.name} maxLength={96} onChange={event => setEdit({
          ...edit,
          draft: {
            ...edit.draft,
            name: event.target.value,
          },
        })} /></label>
        {edit.saved ? <label className="block">Visibility
          <select className={selectStyle} value={visibility} onChange={event => setVisibility(event.target.value)}>
            <option value="private">Private</option>
            <option value="public">Public Library</option>
            {projectId && <option value={projectId}>Share with this Project’s contributors and editors</option>}
            {edit.saved.sharedProjectId && edit.saved.sharedProjectId !== projectId &&
              <option value={edit.saved.sharedProjectId}>Shared with Project #{edit.saved.sharedProjectId}</option>}
          </select>
        </label> : <p>New entries are private. Edit after saving to share specifications.</p>}
        {visibility !== 'private' && <p className="rounded-md bg-muted p-2">Others can read and copy the Library name, material names, measurements, units, coverage, layers, waste and package settings. Check names for confidential information. Existing copies survive unsharing.</p>}
        {edit.draft.items.map((item, index) => <fieldset key={index} className="grid min-w-0 grid-cols-2 gap-2 rounded-md border p-3 text-xs sm:grid-cols-3">
          <legend className="px-1 font-semibold">Item {index + 1}</legend>
          <label>Material<Input value={item.material} maxLength={96} onChange={event => itemChange(index, { material: event.target.value })} /></label>
          <label>Measurement<select className={selectStyle} value={item.basis} onChange={event => itemChange(index, {
            basis: event.target.value as Product['basis'],
            coverage: '',
          })}>{bases.map(key => <option key={key}>{key}</option>)}</select></label>
          <label>Units<select className={selectStyle} value={item.units} onChange={event => itemChange(index, {
            units: event.target.value as Product['units'],
            coverage: '',
          })}><option value="imperial">Imperial</option><option value="metric">Metric</option></select></label>
          <label>Purchase unit<Input maxLength={32} value={item.purchaseUnit} onChange={event => itemChange(index, { purchaseUnit: event.target.value })} /></label>
          <label>Coverage ({unit(item.basis, item.units)}/unit)<Input inputMode="decimal" value={item.coverage} onChange={event => itemChange(index, { coverage: event.target.value })} /></label>
          <label>Unit price ($)<Input inputMode="decimal" value={item.price} onChange={event => itemChange(index, { price: event.target.value })} /></label>
          <label>Layers<Input inputMode="decimal" value={item.layers} onChange={event => itemChange(index, { layers: event.target.value })} /></label>
          <label>Waste (%)<Input inputMode="decimal" value={item.waste} onChange={event => itemChange(index, { waste: event.target.value })} /></label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={item.whole} onChange={event => itemChange(index, { whole: event.target.checked })} />Whole packages</label>
          {(['supplier', 'region', 'sku'] as const).map(key => <label key={key}>{key === 'sku' ? 'SKU' : key === 'supplier' ? 'Supplier' : 'Region'}
            <Input maxLength={96} value={item[key]} onChange={event => itemChange(index, { [key]: event.target.value })} />
          </label>)}
        </fieldset>)}
      </fieldset> : selection ? <>
        <h3 className="break-words font-semibold">{selection.name}</h3>
        <p>Select objects for this copy. Check for overlapping assignments before adding.</p>
        {levels.map(level => {
          const matches = targets.filter(item => item.level === level.id);
          if (!matches.length) return null;
          return <fieldset key={level.id} className="min-w-0 rounded-md border p-3">
            <legend className="font-medium">{level.name}</legend>
            {matches.map(item => <label key={item.id} className="block break-words py-1">
              <input type="checkbox" checked={ids.includes(item.id)} onChange={event =>
                setIds(event.target.checked ? [...ids, item.id] : ids.filter(id => id !== item.id))} />
              {' '}{item.name} · {item.id}
            </label>)}
          </fieldset>;
        })}
        {!targets.length && <p>No Design object supports every measurement in this entry.</p>}
      </> : <>
        <div className="flex flex-wrap items-end gap-2">
          {canManage && <label>Collection<select className={selectStyle} value={scope} onChange={event => {
            setScope(event.target.value as Scope);
            setPages([]);
            setResult(undefined);
          }}>{Object.entries(scopes).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>}
          <label className="min-w-0 flex-1 basis-40">Search Library<Input type="search" maxLength={96} value={search} onChange={event => {
            setPages([]);
            setSearch(event.target.value);
          }} /></label>
          <Button variant="outline" size="sm" onClick={() => setRefresh(value => value + 1)}>Refresh</Button>
        </div>
        {scope === 'mine' && <div className="flex flex-wrap items-end gap-2 rounded-md bg-muted p-3">
          <label className="min-w-0 flex-1 basis-48">Start from
            <select value={source} className={selectStyle} onChange={event => setSource(event.target.value)}>
              <option value="">Blank material</option>
              <optgroup label="Assembly templates">
                {Object.keys(assemblies).map(name => <option value={'assembly:' + name} key={name}>{name}</option>)}
              </optgroup>
              {options.length > 0 && <optgroup label="Current estimate">
                {options.map((item, index) => <option value={index} key={index}>{item.kind} · {item.name} · {item.items.length} item(s) · {item.items[0].supplier || 'No supplier'} · {item.items[0].price || 'Unpriced'}</option>)}
              </optgroup>}
            </select>
          </label>
          <Button size="sm" onClick={create}>New entry</Button>
        </div>}
        {!result && !message && <p role="status">Loading Library…</p>}
        {result && !result.entries.length && <p>No matching entries in {scopes[scope]}.</p>}
        {result?.entries.map(entry => <article key={entry.id} className="min-w-0 space-y-2 rounded-lg border p-3">
          <h3 className="break-words font-semibold">{entry.name} · {entry.kind}</h3>
          {scope === 'mine' && <p className="text-xs">{entry.isPublic ? 'Public' : entry.sharedProjectId ? 'Shared with Project #' + entry.sharedProjectId : 'Private'} · Revision {entry.revision}</p>}
          <ul className="space-y-1 text-xs">{entry.items.map((item, index) => <li className="break-words" key={index}>
            {item.material} · {item.basis} · {item.coverage} {unit(item.basis, item.units)} per {item.purchaseUnit} · {item.layers} {Number(item.layers) === 1 ? 'layer' : 'layers'} · {item.waste}% waste{item.whole && ' · whole packages'}
            {scope === 'mine' && <span className="block text-muted-foreground">{[item.price ? '$' + item.price + ' per ' + item.purchaseUnit : 'Unpriced', item.supplier, item.region, item.sku].filter(Boolean).join(' · ')}</span>}
          </li>)}</ul>
          {canManage && <div className="flex flex-wrap gap-2">
            {onAdd && <Button size="sm" onClick={() => {
              setSelection(entry);
              setIds([]);
            }}>Choose objects</Button>}
            {scope === 'mine' && <Button size="sm" variant="outline" onClick={() => start(entry, entry)}>Edit</Button>}
            <Button size="sm" variant="outline" onClick={() => start(entry)}>Duplicate privately</Button>
          </div>}
        </article>)}
        {result && <div className="flex gap-2">
          <Button size="sm" variant="outline" disabled={!pages.length} onClick={() => setPages(pages.slice(0, -1))}>Previous</Button>
          <Button size="sm" variant="outline" disabled={!result.next} onClick={() => result.next && setPages([...pages, result.next])}>Next</Button>
        </div>}
      </>}
    </div>
    <div className="flex flex-wrap justify-end gap-2 border-t pt-3">
      {edit?.saved && <Button size="sm" disabled={busy} variant="outline" onClick={() => persist(true)}>Delete entry</Button>}
      <Button variant="outline" size="sm" disabled={busy} onClick={() => {
        if (!edit && !selection) onBack();
        setEdit(undefined);
        setSelection(undefined);
        setMessage('');
      }}>{edit || selection ? 'Cancel' : onAdd ? 'Back to estimate' : 'Close'}</Button>
      {edit && <Button size="sm" disabled={busy} onClick={() => persist()}>{busy ? 'Saving…' : 'Save to Library'}</Button>}
      {selection && onAdd && <Button size="sm" disabled={!ids.length || ids.some(id => !targets.some(target => target.id === id))}
        onClick={() => onAdd(copyLibraryEntry(selection, rows, ids))}>Add to estimate</Button>}
    </div>
  </>;
}
