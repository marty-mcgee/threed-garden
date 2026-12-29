'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, FolderOpen, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Input } from '@/components/ui/input';
import { targets, type Definition, type WalkthroughRow, type WalkthroughHint } from '@/libraries/services/project/walkthrough-contract';
import { ProjectTourHints } from './ProjectTourHints';
import { walkthroughTemplates } from './walkthroughs';

const starters = walkthroughTemplates();

type Host = {
  projectId?: number;
  header?: (controls: ReactNode) => ReactNode;
  pointers?: boolean;
  toggle?: ReactNode;
};

const empty: Definition = {
  name: '',
  objective: '',
  hints: [['Design Mode', '']],
};

export function WalkthroughsCRUD(props: Host) {
  const [scope, setScope] = useState(props.header ? 'installation' : 'mine');
  const [project, setProject] = useState(String(props.projectId ?? ''));
  const [locked, setLocked] = useState(false);
  const endpoint = '/api/threed/walkthroughs?scope=' + scope
    + (scope === 'project' ? '&projectId=' + encodeURIComponent(project) : '');
  const scopeControl = (
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <label>Library <select aria-label="Library" className={props.header ? 'h-7 rounded-md border bg-background px-2 text-[11px]' : 'h-8 rounded border bg-background px-2'} disabled={locked}
          value={scope} onChange={e => setScope(e.target.value)}>
          <option value="mine">My walkthroughs</option>
          <option value="project">Project</option>
          <option value="installation">Installation</option>
        </select></label>
        {scope === 'project' && (props.projectId ? <span>Project #{project}</span> :
          <form className="flex flex-wrap items-center gap-1" onSubmit={e => {
            e.preventDefault();
            setProject(String(new FormData(e.currentTarget).get('projectId')));
          }}>
            <Input type="number" aria-label="Project number" name="projectId" placeholder="Project number"
              required min={1} disabled={locked} className="h-8 w-36" />
            <Button type="submit" variant="outline" className="h-8" disabled={locked}>Open</Button>
            {project && <span>Project #{project}</span>}
          </form>)}
      </div>
  );
  return (
    <div className={props.header
      ? 'space-y-2 text-xs [&_[data-slot=button]]:h-7 [&_[data-slot=button]]:text-xs [&_[data-slot=button][data-size=sm]]:px-3 [&_[data-slot=button][data-size=icon]]:w-7 [&_[role=tab]]:h-7 [&_[role=tab]]:text-xs [&_input:not([type=checkbox])]:h-7 [&_input]:text-xs [&_select]:h-7 [&_select]:text-xs'
      : 'space-y-2 text-xs'}>
      {!props.header && scopeControl}
      {scope === 'project' && !project ? <>
        {props.header?.(scopeControl)}
        <p>Open a Project by number.</p>
      </> :
        <Records key={endpoint} {...props} scopeControl={scopeControl} endpoint={endpoint} lock={setLocked} />}
    </div>
  );
}

function Records({ endpoint, lock, header, pointers, toggle, scopeControl }: Host & {
  scopeControl: ReactNode;
  endpoint: string;
  lock: (value: boolean) => void;
}) {
  const [items, setItems] = useState<WalkthroughRow[]>([]);
  const [editable, setEditable] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [query, setQuery] = useState('');
  const [descending, setDescending] = useState(!!header);
  const [sort, setSort] = useState<'id' | 'name'>(header ? 'id' : 'name');
  const [tab, setTab] = useState('setup');
  const [page, setPage] = useState(0);
  const [selection, select] = useState<WalkthroughRow[]>([]);
  const [draft, setDraft] = useState<Definition>();
  const [reading, read] = useState<WalkthroughRow>();
  const [step, setStep] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError('');
    setEditable(false);
    setItems([]);
    select([]);
    setPage(0);
    fetch(endpoint, { signal: controller.signal }).then(async response => {
      const result = await response.json();
      if (!response.ok || !Array.isArray(result.items)) throw new Error(result.error || 'Library unavailable.');
      if (!controller.signal.aborted) {
        setItems(result.items);
        setEditable(result.editable === true);
      }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason.message);
    }).finally(() => {
      if (!controller.signal.aborted) setBusy(false);
    });
    return () => controller.abort();
  }, [endpoint, refresh]);

  function edit(rows: WalkthroughRow[]) {
    setTab('setup');
    select(rows);
    setDraft(rows.length === 1 ? rows[0] : empty);
    lock(true);
    setError('');
  }

  async function submit(remove = false, rows = selection) {
    if (busy || !editable || (remove && !window.confirm('Delete ' + rows.length + ' walkthrough(s)?'))) return;
    lock(true);
    setBusy(true);
    setError('');
    try {
      const definition = draft && {
        name: draft.name,
        objective: draft.objective,
        hints: draft.hints,
      };
      const response = await fetch(endpoint, {
        method: remove ? 'DELETE' : rows.length ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(rows.length ? {
          rows: rows.map(({ id, revision }) => ({
            id,
            revision,
          })),
          definition,
          objective: definition?.objective,
        } : definition),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Save unconfirmed. Refresh to check.');
      setDraft(undefined);
      lock(false);
      setRefresh(value => value + 1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Refresh to check the result.');
      setBusy(false);
      lock(!!draft);
    }
  }

  if (reading) return (
    <div className="space-y-1 rounded-lg border p-2">
      <strong>{reading.name}</strong>
      <p>{reading.objective}</p>
      {header ? <ol className="list-inside list-decimal">{reading.hints.map(([name, tip], i) =>
        <li key={i}><strong>{name}</strong> {tip}</li>)}</ol> : <>
        <p>Step {step + 1} of {reading.hints.length}</p>
        <ProjectTourHints key={step} hints={[reading.hints[step]]} showPointers={!!pointers} />
      </>}
      <div className="flex flex-wrap items-center gap-1">
        {toggle}
        {!header && <>
          <Button variant="outline" size="sm" disabled={!step} onClick={() => setStep(step - 1)}>Back</Button>
          {step + 1 < reading.hints.length &&
            <Button size="sm" onClick={() => setStep(step + 1)}>Next Step</Button>}
        </>}
        <Button size="sm" variant="outline" onClick={() => read(undefined)}>Return to list</Button>
      </div>
    </div>
  );

  if (draft) {
    function changeHint(index: number, hint: WalkthroughHint) {
      setDraft(current => current && ({
        ...current,
        hints: current.hints.map((pair, i) => i === index ? hint : pair),
      }));
    }
    const cancel = () => {
      setDraft(undefined);
      setError('');
      lock(false);
    };
    return (
      <form className={header ? 'space-y-3 text-xs' : undefined} onSubmit={e => { e.preventDefault(); void submit(); }}>
        {header && <>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <h1 className="break-words text-3xl font-bold">{selection.length > 1 ? 'Bulk Edit' : selection[0]?.name ?? 'New Walkthrough'}</h1>
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={cancel}><FolderOpen className="mr-1 size-3" />All Walkthroughs</Button>
          </div>
          {selection.length < 2 && <Tabs value={tab} onValueChange={setTab}>
            <TabsList><TabsTrigger value="setup">Setup</TabsTrigger><TabsTrigger value="steps">Steps and Hints</TabsTrigger></TabsList>
          </Tabs>}
        </>}
        <p>Custom guides use numbered hints. Automatic checks apply to built-in guides.</p>
        <fieldset disabled={busy} className="grid min-w-0 gap-2" onInvalidCapture={event => {
          if (header && event.target instanceof HTMLElement) {
            const target = event.target;
            event.preventDefault();
            setTab(target.tagName === 'TEXTAREA' ? 'steps' : 'setup');
            setError('Complete the title, objective and every hint.');
            requestAnimationFrame(() => target.focus());
          }
        }}>
          <div className={header ? tab === 'setup' ? 'grid gap-3 rounded-lg border p-4' : 'hidden' : 'contents'}>
          {!header && <strong>{selection.length > 1 ? 'Bulk Edit ' + selection.length : selection.length ? 'Edit Walkthrough' : 'Add Walkthrough'}</strong>}
          {!selection.length && <label>Start from <select className="h-8 rounded border bg-background" defaultValue=""
            onChange={e => {
              if ((draft.name || draft.objective || draft.hints.some(pair => pair[1])) &&
                !window.confirm('Replace this draft with the selected template?')) {
                e.target.value = '';
                return;
              }
              setDraft(e.target.value ? starters[Number(e.target.value)] : empty);
            }}>
            <option value="">Blank walkthrough</option>
            {starters.map((item, i) => <option key={item.name} value={i}>{item.name}</option>)}
          </select></label>}
          {selection.length < 2 && <label>Title<Input required maxLength={96} value={draft.name}
            onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>}
          <label>Learning objective<Input required maxLength={240} value={draft.objective}
            onChange={e => setDraft({ ...draft, objective: e.target.value })} /></label>
          </div>
          {selection.length < 2 && <div className={header ? tab === 'steps' ? 'grid gap-2' : 'hidden' : 'contents'}>
            {draft.hints.map(([name, tip], i) => (
              <div key={i} className="grid gap-1 rounded border p-2">
                <div className="flex flex-wrap items-center gap-1">
                  <label>Step {i + 1} <select className="h-8 rounded border bg-background" value={name}
                    onChange={e => changeHint(i, [e.target.value as WalkthroughHint[0], tip])}>
                    {targets.map(target => <option key={target}>{target}</option>)}
                  </select></label>
                  <Button type="button" size="sm" variant="outline" disabled={draft.hints.length === 1}
                    onClick={() => setDraft({ ...draft, hints: draft.hints.filter((_, j) => i !== j) })}>Remove</Button>
                </div>
                <textarea aria-label={'Hint ' + (i + 1)} required maxLength={400} className="rounded border bg-background p-2"
                  placeholder="Where to click and what to expect" value={tip} onChange={e => changeHint(i, [name, e.target.value])} />
              </div>
            ))}
            <Button type="button" variant="outline" size="sm" disabled={draft.hints.length >= 12}
              onClick={() => setDraft({ ...draft, hints: [...draft.hints, ['Select', '']] })}>Add Step</Button>
          </div>}
          {error && <p role="alert">{error}</p>}
          <div className="flex gap-2">
            <Button type="submit" variant="success" size="sm">Save Changes</Button>
            <Button type="button" size="sm" variant="outline" onClick={cancel}>Cancel</Button>
          </div>
        </fieldset>
      </form>
    );
  }
  const filtered = items.filter(item => (item.id + ' ' + item.name + ' ' + item.objective).toLowerCase().includes(query.toLowerCase()));
  if (header) {
    const pageSize = 25;
    const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const current = Math.min(page, pages - 1);
    const visible = filtered.sort((a, b) => (descending ? -1 : 1) *
      ((sort === 'name' ? a.name.localeCompare(b.name) : 0) || a.id - b.id))
      .slice(current * pageSize, (current + 1) * pageSize);
    function navigate(index = 0) {
      select([]);
      setPage(index);
    }
    function heading(key: 'id' | 'name', name: string) {
      const Arrow = descending ? ArrowDown : ArrowUp;
      return <TableHead aria-sort={sort !== key ? 'none' : descending ? 'descending' : 'ascending'}>
        <button className="inline-flex items-center gap-1" onClick={() => {
          navigate();
          setDescending(key === sort && !descending);
          setSort(key);
        }}>{name}{sort === key && <Arrow className="size-3" />}</button>
      </TableHead>;
    }
    return <>
      {header(<>
        <Badge variant="secondary" className="text-xs">{busy || error ? '\u2014' : filtered.length}</Badge>
        <div className="relative min-w-0 grow basis-48">
          <Search aria-hidden="true" className="absolute left-2 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search walkthroughs" placeholder="Search name, objective or ID" maxLength={200}
            className="h-7 pl-7 text-xs" value={query} onChange={e => { setQuery(e.target.value); navigate(); }} />
        </div>
        {scopeControl}
        <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={!query}
          onClick={() => { setQuery(''); navigate(); }}>Reset filters</Button>
        {editable && <Button size="sm" variant="success" className="h-7 text-xs" disabled={busy}
          onClick={() => edit([])}><Plus aria-hidden="true" className="mr-1 size-3" />Add Walkthrough</Button>}
        <Button size="sm" variant="outline" className="h-7 text-xs" disabled={busy}
          onClick={() => setRefresh(refresh + 1)}><RefreshCw aria-hidden="true" className="mr-1 size-3" />Refresh</Button>
      </>)}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {busy ? <p role="status">Loading walkthroughs...</p> : <>
        <p className="text-xs text-muted-foreground">{items.length} walkthroughs &middot; {items.reduce((sum, row) => sum + row.hints.length, 0)} steps</p>
        {selection.length > 0 && <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => edit(selection)}>Bulk Edit</Button>
          <Button variant="outline" size="sm" onClick={() => void submit(true)}>Delete selected ({selection.length})</Button>
          <Button variant="outline" size="sm" onClick={() => select([])}>Clear selection</Button>
        </div>}
        <div className="overflow-x-auto rounded-md border"><Table className="text-xs">
          <TableHeader><TableRow>
            {editable && <TableHead><input type="checkbox" aria-label="Select this page" disabled={!visible.length}
              checked={!!visible.length && selection.length === visible.length}
              onChange={event => select(event.target.checked ? visible : [])} /></TableHead>}
            {heading('id', 'ID')}{heading('name', 'Walkthrough')}
            <TableHead>Steps</TableHead><TableHead>Revision</TableHead><TableHead className="text-right">Actions</TableHead>
          </TableRow></TableHeader>
          <TableBody>{visible.map(row => <TableRow key={row.id}>
            {editable && <TableCell><input type="checkbox" aria-label={'Select ' + row.name} checked={selection.includes(row)}
              onChange={e => select(e.target.checked ? [...selection, row] : selection.filter(item => item !== row))} /></TableCell>}
            <TableCell>#{row.id}</TableCell>
            <TableCell><button className="font-medium hover:underline" onClick={() => read(row)}>{row.name}</button>
              <p className="max-w-xs truncate text-muted-foreground" title={row.objective}>{row.objective}</p></TableCell>
            <TableCell>{row.hints.length}</TableCell><TableCell>{row.revision}</TableCell>
            <TableCell><div className="flex justify-end gap-1">{editable ? <>
              <Button size="icon" variant="ghost" className="size-8" aria-label={'Edit ' + row.name}
                title="Edit Walkthrough" onClick={() => edit([row])}><Pencil className="size-4" /></Button>
              <Button size="icon" variant="ghost" className="size-8 text-destructive" aria-label={'Delete ' + row.name}
                title="Delete Walkthrough" onClick={() => void submit(true, [row])}><Trash2 className="size-4" /></Button>
            </> : 'Read only'}</div></TableCell>
          </TableRow>)}
          {!visible.length && <TableRow><TableCell colSpan={editable ? 6 : 5}>{query ? 'No matches.' : 'No walkthroughs yet.'}</TableCell></TableRow>}
          </TableBody>
        </Table></div>
        <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
          <span>{filtered.length} matching &middot; Page {current + 1} of {pages}</span>
          <Button size="sm" variant="outline" disabled={!current} onClick={() => navigate(current - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={current + 1 >= pages} onClick={() => navigate(current + 1)}>Next</Button>
        </div>
      </>}
    </>;
  }
  if (descending) filtered.reverse();
  const offset = page * 10;
  const controls = <>
    <span className="rounded border px-2">{filtered.length}</span>
    <label className="relative min-w-32 flex-1"><Search className="absolute left-2 top-2 size-4" />
      <Input type="search" aria-label="Search walkthroughs" placeholder="Search walkthroughs" className="h-8 pl-7" value={query}
        onChange={e => { setQuery(e.target.value); setPage(0); select([]); }} /></label>
    {editable && <Button size="sm" variant="success" disabled={busy} onClick={() => edit([])}>Add Walkthrough</Button>}
    <Button size="sm" variant="outline" disabled={busy} onClick={() => setRefresh(refresh + 1)}>Refresh</Button>
  </>;
  return <>
    <div className="flex flex-wrap items-center gap-1">{controls}</div>
    {error ? <p role="alert">{error}</p> : busy ? <p role="status">Loading walkthroughs...</p> :
      <div className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span>{filtered.length ? offset + 1 : 0}-{Math.min(offset + 10, filtered.length)} of {filtered.length}</span>
          <button onClick={() => { setDescending(!descending); setPage(0); select([]); }}>Title {descending ? 'Z-A' : 'A-Z'}</button>
          {selection.length > 0 && <>
            <Button variant="outline" size="sm" onClick={() => edit(selection)}>Bulk Edit</Button>
            <Button variant="outline" size="sm" onClick={() => void submit(true)}>Delete selected ({selection.length})</Button>
          </>}
          {filtered.length > 10 && <>
            <Button size="sm" variant="outline" disabled={!page} onClick={() => { setPage(page - 1); select([]); }}>Previous</Button>
            <Button size="sm" variant="outline" disabled={offset + 10 >= filtered.length} onClick={() => { setPage(page + 1); select([]); }}>Next</Button>
          </>}
        </div>
        {filtered.slice(offset, offset + 10).map(item => (
          <div key={item.id} className="flex flex-wrap items-center gap-2 rounded border p-2">
            {editable && <input type="checkbox" aria-label={'Select ' + item.name} checked={selection.includes(item)}
              onChange={e => select(e.target.checked ? [...selection, item] : selection.filter(row => row !== item))} />}
            <button className="min-w-32 flex-1 break-words text-left" onClick={() => { read(item); setStep(0); }}>
              <strong className="underline">{item.name}</strong><span className="block">{item.objective}</span>
            </button>
            {editable && <>
              <Button variant="outline" size="sm" onClick={() => edit([item])}>Edit</Button>
              <Button variant="outline" size="sm" onClick={() => void submit(true, [item])}>Delete</Button>
            </>}
          </div>
        ))}
      </div>}
  </>;
}
