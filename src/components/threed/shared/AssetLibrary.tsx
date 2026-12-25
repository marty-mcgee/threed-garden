'use client';

import { useState, type DragEventHandler, type ReactNode } from 'react';
import { LayoutGrid, List, type LucideIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AdminListPageControls as PageControls } from '@/components/admin/shared/AdminListControls';
import { ModelFieldHelp as FieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { ListFilter, ListToolbar } from './ListToolbar';

export interface LibraryEntry {
  id: number;
  name: string;
  thumbnail?: string | null;
  detail?: string;
  categories: string[];
  personal: boolean;
  publicLibrary?: boolean;
  assigned?: boolean;
  selected?: boolean;
  badge?: ReactNode;
  action: string;
  disabled?: boolean;
  onAction: () => void;
  onInspect?: () => void;
  onDragStart?: DragEventHandler<HTMLElement>;
}

interface Props {
  label: string;
  entries: LibraryEntry[];
  icon: LucideIcon;
  initialView?: 'grid' | 'list';
  busy?: boolean;
  empty?: ReactNode;
  // Models already share a hierarchical collection and search with Project Assets.
  collection?: {
    search: string;
    onSearchChange: (query: string) => void;
    category: string;
    hasPublicItems: boolean;
  };
}

export function AssetThumbnail({ src, icon: Icon }: { src?: string | null; icon: LucideIcon }) {
  const [failed, setFailed] = useState<string>();
  return src && failed !== src
    ? <img src={src} alt="" loading="lazy" decoding="async" draggable={false}
        onError={() => setFailed(src ?? undefined)} className="size-full object-contain" />
    : <Icon className="size-6 text-muted-foreground" aria-hidden="true" />;
}

function LibraryCard({ entry, icon, grid, busy }: {
  entry: LibraryEntry;
  icon: LucideIcon;
  grid: boolean;
  busy: boolean;
}) {
  const { name, action, personal, publicLibrary, selected, assigned } = entry;
  const summary = <>
    <span className={`flex shrink-0 items-center justify-center overflow-hidden rounded bg-muted/50 ${grid ? 'aspect-square w-full' : 'size-11'}`}>
      <AssetThumbnail src={entry.thumbnail} icon={icon} />
    </span>
    <span className="block min-w-0 flex-1 space-y-1 [overflow-wrap:anywhere]">
      <span className="block font-medium">{name}</span>
      {entry.detail && <span className="block text-[11px] text-muted-foreground">{entry.detail}</span>}
      <span className="flex flex-wrap gap-1 text-[10px]">
        {personal && <span className="rounded bg-muted px-1.5 py-0.5">Personal</span>}
        {publicLibrary && <span className="rounded bg-cyan-500/10 px-1.5 py-0.5 text-cyan-800 dark:text-cyan-200">Public Library</span>}
        {assigned && <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-800 dark:text-emerald-200">Assigned</span>}
        {[...new Set(entry.categories)].map(category => <span key={category} className="rounded border px-1 py-0.5">{category}</span>)}
        {entry.badge}
      </span>
    </span>
  </>;
  const layout = grid ? 'block w-full space-y-1.5' : 'flex min-w-0 flex-[1_1_8rem] items-center gap-2';
  return <li className={`flex min-w-0 gap-2 rounded-lg border bg-card p-2 text-xs text-card-foreground ${grid ? 'flex-col justify-between' : 'flex-wrap items-center'} ${selected ? 'border-cyan-500 ring-1 ring-cyan-500/40' : ''}`}
    draggable={Boolean(entry.onDragStart) && !busy} onDragStart={busy ? undefined : entry.onDragStart}>
    {entry.onInspect
      ? <button type="button" className={`${layout} rounded text-left focus-visible:ring-2 focus-visible:ring-ring ${entry.onDragStart ? 'cursor-grab active:cursor-grabbing' : ''}`}
          aria-label={`Inspect ${name}`} aria-pressed={!!selected} disabled={busy} onClick={entry.onInspect}>{summary}</button>
      : <div className={layout}>{summary}</div>}
    <Button type="button" size="sm" variant={assigned || selected || action === 'Inspect' ? 'outline' : 'default'}
      className={`h-7 max-w-full px-2 text-xs [@media(pointer:coarse)]:min-h-11 ${grid ? 'w-full' : 'ml-auto'}`}
      disabled={busy || entry.disabled} onClick={entry.onAction} title={`${action} ${name}`}>
      {action}<span className="sr-only"> {name}</span>
    </Button>
  </li>;
}

/** Hosts supply only authorized records and keep their own assignment and placement actions. */
export function AssetLibrary({ label, entries, icon, initialView = 'list', busy = false, empty, collection }: Props) {
  const [view, setView] = useState(initialView);
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [category, setCategory] = useState('');
  const [assignment, setAssignment] = useState('');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(25);
  const query = collection?.search ?? search;
  const term = query.trim().toLowerCase();
  const categories = collection ? [] : [...new Set(entries.flatMap(entry => entry.categories))].sort((a, b) => a.localeCompare(b));
  const showSources = collection?.hasPublicItems || entries.some(entry => entry.publicLibrary);
  const showAssignment = entries.some(entry => entry.assigned !== undefined);
  const matches = entries.filter(entry =>
    (!source || (source === 'personal' ? entry.personal : entry.publicLibrary))
    && (!assignment || entry.assigned === (assignment === 'assigned'))
    && (!category || entry.categories.includes(category))
    && (collection || !term || [entry.name, entry.detail, ...entry.categories].some(text => text?.toLowerCase().includes(term))));
  const pages = Math.max(1, Math.ceil(matches.length / size));
  const scope = collection?.category;
  const [previousScope, setPreviousScope] = useState(scope);
  if (scope !== previousScope) {
    setPreviousScope(scope);
    setPage(0);
  }
  const index = Math.min(page, pages - 1);
  const grid = view === 'grid';
  const update = (setter: (value: string) => void) => (value: string) => {
    setPage(0);
    setter(value);
  };
  return <section aria-label={`${label} browser`} className="min-w-0 space-y-2 text-xs">
    <ListToolbar label={`Search ${label}`} value={query} disabled={busy} onChange={update(collection?.onSearchChange ?? setSearch)}>
      <div className="flex items-center gap-0.5 rounded-md border p-0.5" role="group" aria-label={`${label} view`}>
        {(['grid', 'list'] as const).map(mode => {
          const Icon = mode === 'grid' ? LayoutGrid : List;
          return <Button type="button" size="icon" key={mode} aria-label={mode === 'grid' ? 'Grid view' : 'List view'}
            aria-pressed={mode === view} variant={mode === view ? 'secondary' : 'ghost'} className="size-7" onClick={() => setView(mode)}>
            <Icon className="size-3.5" aria-hidden="true" />
          </Button>;
        })}
      </div>
      <FieldHelp label={label}>
        Search by name or narrow the list with filters. Personal marks your own records. Public Library marks shared records.
        {showAssignment ? ' Assignment connects an asset to this Module.' : ' Use the action on each card to select or place that asset.'}
      </FieldHelp>
    </ListToolbar>
    <div className="flex flex-wrap items-center gap-1.5">
      {(categories.length > 0 || category) && <ListFilter label="Asset Category" value={category} disabled={busy}
        onChange={update(setCategory)} options={[
          { value: '', label: 'All categories' },
          ...categories.map(value => ({ value, label: value })),
        ]} />}
      {(showSources || source) && <ListFilter label="Asset source" value={source} disabled={busy} onChange={update(setSource)} options={[
        { value: '', label: 'All sources' },
        { value: 'personal', label: 'Personal' },
        { value: 'public', label: 'Public Library' },
      ]} />}
      {showAssignment && <ListFilter label="Module assignment" value={assignment} disabled={busy} onChange={update(setAssignment)} options={[
        { value: '', label: 'All assets' },
        { value: 'assigned', label: 'Assigned' },
        { value: 'available', label: 'Available' },
      ]} />}
      <span role="status" className="ml-auto text-muted-foreground">{matches.length} {matches.length === 1 ? 'result' : 'results'}</span>
    </div>
    {matches.length > 25 && <PageControls pageSizeLabel={`${label} per page`} pageSize={size} pageIndex={index}
      pages={pages} navigationDisabled={busy} setPage={change => setPage(typeof change === 'function' ? change(index) : change)}
      onPageSizeChange={value => { setSize(value); setPage(0); }} />}
    {matches.length === 0
      ? <div className="py-4 text-center text-muted-foreground">{empty ?? 'No assets match these filters.'}</div>
      : <ul className={grid ? 'grid min-w-0 grid-cols-[repeat(auto-fill,minmax(min(100%,7rem),1fr))] gap-2' : 'space-y-2'}>
          {matches.slice(index * size, (index + 1) * size).map(entry =>
            <LibraryCard key={entry.id} entry={entry} icon={icon} grid={grid} busy={busy} />)}
        </ul>}
  </section>;
}
