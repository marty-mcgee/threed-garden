'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Clapperboard, ListFilter, RefreshCw } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { ModelFieldHelp } from '@/components/admin/threed/models/ModelFieldHelp';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AnimationPresets } from './AnimationPresets';
import { useAnimationCategories } from './AnimationCategories';
import type { AnimationActionSlot } from '@/libraries/services/threed/animations/action-slots';
import { LIBRARY_ACTIONS, type Assignment } from '@/libraries/services/threed/animations/contracts';

import type { ClipReport } from './inspectSceneAnimations';
import { ACTION_CANDIDATES, ACTION_FALLBACK, ANIMATION_ORDER, CONTROLLED_MOVEMENT_KEYS, type AnimationActionKey } from '@/libraries/utils/animation';
import type { PlaybackMode } from '@/libraries/utils/sceneAnimationClips';

type Check = {
  mapping: Mapping;
  revision: number;
  report?: ClipReport;
  modelName?: string;
  bundleSize?: number;
  error?: string;
};
type Preview = {
  actionKey: string;
  animationId: number | null;
  mode?: PlaybackMode;
  revision?: number;
  name?: string;
};
type Clip = { id: number; name: string; fileName: string; clipIndex: number; isActive: boolean };
type Mapping = { slots?: AnimationActionSlot[]; modelId: number | null; assignments: Assignment[]; inherited: Assignment[]; animations: Clip[]; effective: { actionKey: string; source: string; state: string; animationId: number | null }[] };
async function request(url: string, init?: RequestInit) {
  const response = await fetch(url, { ...init, cache: 'no-store' });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || 'Animation assignment request failed');
  return result;
}
const label = (key: string) => key.replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, first => first.toUpperCase());
const choice = (assignment?: Assignment) => !assignment ? 'inherit' : assignment.mode === 'disabled' ? 'disabled' : String(assignment.animationId);

type AssignmentTargetProps = { characterId: number; modelId?: never } | { modelId: number; characterId?: never };
type AssignmentHost = {
  onStateChange?: (state: { dirty: boolean; busy: boolean }) => void;
};

export function ModelAnimationAssignments(props: { modelId: number } & AssignmentHost) {
  return <CharacterAnimationAssignments {...props} />;
}

export function CharacterAnimationAssignments(props: AssignmentTargetProps & AssignmentHost) {
  const target = props.modelId !== undefined ? 'model' : 'character';
  const targetId = props.modelId ?? props.characterId;
  const saveLabel = target === 'model' ? 'Save to Model' : 'Save to Character';
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [clips, setClips] = useState<Clip[]>([]);
  const [total, setTotal] = useState(0);
  const [category, setCategory] = useState('');
  const { categories, error: categoryError } = useAnimationCategories();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [libraryError, setLibraryError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const previewFrame = useRef<HTMLIFrameElement>(null);
  const previewPanel = useRef<HTMLElement>(null);
  const [previewClips, setPreviewClips] = useState<Clip[]>([]);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewLibraryError, setPreviewLibraryError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setPreviewLoading(true); setPreviewLibraryError('');
    void (async () => {
      const collected = new Map<number, Clip>();
      let offset = 0;
      try {
        while (!controller.signal.aborted) {
          const result = await request(`/api/threed/animations?limit=200&offset=${offset}&sort=name&direction=asc`, { signal: controller.signal });
          if (controller.signal.aborted) return;
          for (const clip of result.data as Clip[]) collected.set(clip.id, clip);
          offset += result.data.length;
          if (offset >= result.pagination.total || !result.data.length) break;
        }
        if (!controller.signal.aborted) setPreviewClips([...collected.values()]);
      } catch (cause) {
        if (!controller.signal.aborted) setPreviewLibraryError(cause instanceof Error ? cause.message : 'Animation choices unavailable');
      } finally { if (!controller.signal.aborted) setPreviewLoading(false); }
    })();
    return () => controller.abort();
  }, [reload]);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const send = () => previewFrame.current?.contentWindow?.postMessage({
      type: 'threed-preview-animation',
      animationId: preview?.animationId ?? null,
      action: preview?.mode ? preview.actionKey : undefined,
      mode: preview?.mode,
      revision: preview?.revision,
    }, window.location.origin);
    const ready = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.source === previewFrame.current?.contentWindow && event.data?.type === 'threed-preview-ready') send();
    };
    window.addEventListener('message', ready);
    send();
    return () => window.removeEventListener('message', ready);
  }, [preview]);
  const endpoint = `/api/threed/animation-assignments?target=${target}&targetId=${targetId}`;
  useEffect(() => {
    const controller = new AbortController();
    setError(''); setMapping(null);
    request(endpoint, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) { setMapping(result.data); setDrafts({}); }
    }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint, reload]);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setLibraryError('');
    const timer = setTimeout(() => {
      request(`/api/threed/animations?limit=200&offset=${page * 200}&search=${encodeURIComponent(search)}&sort=name&direction=asc${category ? `&categoryId=${category}` : ''}`, { signal: controller.signal })
        .then(result => { if (!controller.signal.aborted) { setClips(result.data); setTotal(result.pagination.total); } })
        .catch(err => { if (!controller.signal.aborted) setLibraryError(err.message); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [page, search, reload, category]);
  async function save(actionKey: string, value: string) {
    if (busy) return;
    setBusy(true); setNotice(''); setError('');
    try {
      if (value === 'inherit') await request(`${endpoint}&actionKey=${encodeURIComponent(actionKey)}`, { method: 'DELETE' });
      else await request('/api/threed/animation-assignments', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ target, targetId, actionKey, mode: value === 'disabled' ? 'disabled' : 'assigned', animationId: value === 'disabled' ? null : Number(value) }) });
      const result = await request(endpoint);
      setMapping(result.data);
      setPreview(previous => previous?.actionKey === actionKey ? null : previous);
      setDrafts(previous => { const next = { ...previous }; delete next[actionKey]; return next; });
      setNotice(`${mapping?.slots?.find(slot => slot.actionKey === actionKey)?.name ?? label(actionKey)} assignment saved.`);
    } catch (err) { setError(`${err instanceof Error ? err.message : 'Could not save'}. Refresh assignments to verify before retrying.`); }
    finally { setBusy(false); }
  }
  const [slotSearch, setSlotSearch] = useState('');
  const [slotCategory, setSlotCategory] = useState('');
  const [mode, setMode] = useState<PlaybackMode>('controlled');
  const [view, setView] = useState('all');
  const [check, setCheck] = useState<Check>();
  const revision = useRef(0);
  const current = check?.mapping === mapping ? check : undefined;
  const report = current?.report?.[mode];

  useEffect(() => {
    if (!mapping || typeof window === 'undefined') return;
    const id = ++revision.current;
    const origin = window.location.origin;
    const frame = previewFrame.current?.contentWindow;
    const send = () => frame?.postMessage({ type: 'threed-inspect-animations', revision: id, mapping }, origin);
    const timeout = setTimeout(() => setCheck({
      mapping, revision: id, error: 'Waiting for the rig. Refresh assignments to retry.',
    }), 90000);
    const receive = (event: MessageEvent) => {
      if (event.origin !== origin || event.source !== frame) return;
      if (event.data?.type === 'threed-preview-ready') send();
      if (event.data?.type === 'threed-animation-report' && event.data.revision === id) {
        clearTimeout(timeout);
        setCheck({ ...event.data, mapping });
      }
    };
    window.addEventListener('message', receive);
    setPreview(previous => previous?.mode ? null : previous);
    send();
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
    };
  }, [mapping]);

  const slotName = (key: string) => mapping?.slots?.find(slot => slot.actionKey === key)?.name ?? label(key);
  const dirtyCount = Object.entries(drafts).filter(([key, value]) => value !== choice(mapping?.assignments.find(row => row.actionKey === key))).length;
  useEffect(() => { props.onStateChange?.({ dirty: dirtyCount > 0, busy }); }, [dirtyCount, busy, props.onStateChange]);
  function refreshAssignments() {
    if (dirtyCount && !confirm('Refresh assignments and discard unsaved changes?')) return;
    setNotice(''); setReload(value => value + 1);
  }
  const keys = [...new Set([...(mapping?.slots ?? []).slice().sort((a, b) => (a.categoryName ?? 'Uncategorized').localeCompare(b.categoryName ?? 'Uncategorized') || a.name.localeCompare(b.name)).map(slot => slot.actionKey), ...LIBRARY_ACTIONS, ...(mapping?.assignments ?? []).map(row => row.actionKey), ...(mapping?.inherited ?? []).map(row => row.actionKey)])];
  const rows = new Map(keys.map(key => {
    const effective = mapping?.effective.find(row => row.actionKey === key);
    const own = mapping?.assignments.find(row => row.actionKey === key);
    const inherited = mapping?.inherited.find(row => row.actionKey === key);
    const custom = mapping?.slots?.some(slot => slot.actionKey === key);
    const source = own ? target : inherited ? 'model' : custom && !report?.[key]?.name ? 'unmapped' : 'app';
    const selected = own ?? inherited;
    const result = report?.[key];
    const disabled = effective?.state === 'disabled' || selected?.mode === 'disabled';
    const unavailable = !disabled && (Boolean(result?.error) || (selected && effective?.state === 'unavailable') || (result && !result.name));
    const changed = drafts[key] !== undefined && drafts[key] !== choice(own);
    return [key, { source, own, inherited, selected, effective, result, disabled, unavailable, changed }] as const;
  }));
  function matches(key: string, filter: string) {
    const row = rows.get(key)!;
    if (filter === 'all') return true;
    if (filter === 'disabled') return row.disabled;
    if (filter === 'missing') return row.unavailable;
    if (filter === 'fallback') return !!row.result?.fallback || row.result?.rule === 'App Run substitution';
    if (filter === 'changed') return row.changed;
    return row.source === filter;
  }
  const views = [
    ['all', 'All actions'],
    ...(target === 'character' ? [['character', 'Character mappings']] : []),
    ['model', 'Model mappings'],
    ['app', 'App rules'],
    ['unmapped', 'Unmapped custom actions'],
    ['disabled', 'Disabled'],
    ['missing', 'Unavailable'],
    ['fallback', 'Substitutions'],
    ['changed', 'Unsaved'],
  ];
  const actionKeys = keys.filter(key => {
    const slot = mapping?.slots?.find(slot => slot.actionKey === key);
    const group = slot ? slot.categoryName ?? 'Uncategorized' : 'Built-in Actions';
    return matches(key, view) && (!slotCategory || slotCategory === group) && `${slotName(key)} ${group} ${report?.[key]?.name ?? ''}`.toLowerCase().includes(slotSearch.trim().toLowerCase());
  });
  const filteredIds = new Set(clips.map(clip => clip.id));
  const available = new Map([...previewClips, ...clips, ...(mapping?.animations ?? [])].map(clip => [clip.id, clip]));
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain">
    <div className="flex shrink-0 flex-wrap items-center gap-2">
      {mapping && <AnimationPresets key={`${target}-${targetId}`} target={target} targetId={targetId} slots={mapping.slots ?? []} assignments={mapping.assignments} inherited={mapping.inherited} modelId={mapping.modelId} animations={mapping.animations} dirty={dirtyCount > 0} disabled={busy} onBusyChange={setBusy} onApplied={async () => { const result = await request(endpoint); setMapping(result.data); setDrafts({}); }} />}
      <Button variant="outline" size="sm" className="h-8 text-xs" disabled={busy} onClick={refreshAssignments}>
        <RefreshCw aria-hidden="true" className="size-3.5" />Refresh assignments
      </Button>
      <nav aria-label="Animation management" className="flex min-w-0 flex-wrap items-center gap-2 lg:ml-auto">
        <Button asChild variant="outline" size="sm" className="h-8 text-xs"><Link href="/admin/threed/animation-slots">Manage Slots</Link></Button>
        <Button asChild variant="outline" size="sm" className="h-8 text-xs"><Link href="/admin/threed/animation-categories">Animation Categories</Link></Button>
        <Button asChild variant="outline" size="sm" className="h-8 text-xs"><Link href="/admin/threed/animations">Animations Library</Link></Button>
      </nav>
    </div>
    <section aria-label="Mapping priority" className="admin-editor-panel shrink-0 rounded-lg border px-3 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
        <p className="font-medium">{target === 'character' && 'Character mapping → '}Model mapping → Built-in App rules</p>
        <span className="text-muted-foreground">{target === 'model'
          ? 'Changes apply to every Character that inherits this action from this Model.'
          : 'Changes apply only to this Character. Its own setting takes priority, including Disabled.'}</span>
        {target === 'character' && mapping?.modelId && <Link className="underline underline-offset-2 lg:ml-auto"
          href={`/admin/threed/models/${mapping.modelId}?tab=animations`}>
          Model defaults · {current?.modelName ?? 'Model'} #{mapping.modelId}
        </Link>}
      </div>
      <details className="mt-1">
        <summary className="cursor-pointer font-medium">How App rules choose a clip</summary>
        <div className="mt-2 max-h-48 space-y-2 overflow-auto text-muted-foreground">
          <p>Saving a clip or Disabled creates a manual mapping. Saving Inherit, Use built-in App rules or No manual mapping clears the assignment on this {target === 'character' ? 'Character' : 'Model'}. Presets copy saved Library mappings and Disabled, including those inherited from the Model. To include an App rule’s motion in a preset, select a matching Library clip and save it. Reload the Scene after saving.</p>
          <p>App rules start with clips embedded in the Model. Models with “farmer_female” or “farmer female” in the name or “sk_chr_farmer_female_01.fbx” in the file path also load the Farmer Female bundle. Bundled actions replace embedded clips of the same name. {current?.bundleSize !== undefined && (current.bundleSize ? `This Model qualifies for ${current.bundleSize} bundled actions.` : 'This Model uses no Farmer Female bundle.')}</p>
          <p>Controlled movement uses the Model’s clip-name map first. Then the app matches names without regard to case, first exactly, then by substring in either direction. If nothing matches and every name is generic (for example, Anim_0 and Anim_1), it uses clip order. Each action lists its position.</p>
          <p>Missing movement clips use the alternatives under each action’s Rules. Controlled Idle can use the first clip. When Run is missing or repeats Walk or Idle, compatible rigs can use Running.fbx, even with a saved mapping.</p>
          <p>Controlled tasks require the exact action key. Autonomous Characters try the exact key before the clip-name map and fallback rules. Custom actions require a matching clip or a mapping.</p>
          {target === 'model' && <p>Static Models require no assignments. These mappings apply to Characters using this Model. Standalone Scene Model playback is unavailable.</p>}
        </div>
      </details>
    </section>
    <details className="shrink-0 text-xs">
      <summary className="cursor-pointer"><ListFilter aria-hidden="true" className="mr-1 inline size-3.5" />Filter Library choices for mapping{search || category || page ? ' · Filters active' : ''}</summary>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <Input aria-label="Search animation choices" placeholder="Search animation files or names…" value={search} disabled={busy} onChange={event => { setSearch(event.target.value); setPage(0); }} className="h-8 min-w-0 w-64 max-w-full text-xs" />
        <select aria-label="Filter animation choices by category" className="h-8 min-w-40 rounded border bg-background px-2 text-xs" value={category} disabled={busy || !!categoryError} onChange={e => { setCategory(e.target.value); setPage(0); }}><option value="">All categories</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs"><span>{loading ? 'Loading choices…' : `${total} matching clips · page ${page + 1}`}</span><Button size="sm" variant="ghost" disabled={busy || loading || page === 0} onClick={() => setPage(value => value - 1)}>Previous choices</Button><Button size="sm" variant="ghost" disabled={busy || loading || (page + 1) * 200 >= total} onClick={() => setPage(value => value + 1)}>Next choices</Button></div>
    </details>
    {notice && <p role="status" className="text-sm text-green-500">{notice}</p>}
    {categoryError && <p role="alert" className="text-xs text-destructive">{categoryError}</p>}
    {(error || libraryError) && <p role="alert" className="text-sm text-destructive">{error || libraryError}</p>}
    <div className="grid min-w-0 shrink-0 grid-cols-1 gap-3 lg:min-h-[28rem] lg:flex-1 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:grid-rows-1">
      <aside ref={previewPanel} tabIndex={-1} className="admin-editor-panel flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border" aria-label={`${target} animation preview`}>
        <div className="flex min-h-11 shrink-0 flex-wrap items-center gap-2 border-b bg-muted/30 px-3 py-1.5">
          <Clapperboard aria-hidden="true" className="size-4 text-violet-600 dark:text-violet-400" />
          <h3 className="mr-auto text-sm font-medium">{preview ? `Preview: ${slotName(preview.actionKey)}` : target === 'model' ? 'Model rig preview' : 'Character Preview'}</h3>
          {preview && actionKeys.includes(preview.actionKey) && <Button variant="outline" size="sm" className="text-xs lg:hidden"
            onClick={() => document.getElementById(`animation-${target}-${targetId}-${preview.actionKey}`)?.focus()}>Back to action</Button>}
          {preview && <Button size="sm" variant="outline" className="text-xs" onClick={() => setPreview(null)}>T-Pose</Button>}
        </div>
        <section className="shrink-0 border-b px-3 py-2" aria-label="Independent animation preview">
          <label className="block text-xs font-medium" htmlFor={`preview-animation-${target}-${targetId}`}>Preview any animation</label>
          <select id={`preview-animation-${target}-${targetId}`} className="mt-1 h-8 w-full rounded-md border bg-background px-2 text-xs"
            disabled={previewLoading || !!previewLibraryError} value={preview?.mode ? 'resolved' : preview?.animationId ?? ''}
            onChange={event => setPreview(event.target.value ? { actionKey: 'Library animation', animationId: Number(event.target.value) } : null)}>
            <option value="">T-Pose</option>
            {preview?.mode && <option value="resolved">Action · {preview.name}</option>}
            {preview?.animationId && !previewClips.some(clip => clip.id === preview.animationId) && <option value={preview.animationId}>{available.get(preview.animationId)?.name ?? `Animation #${preview.animationId}`}</option>}
            {previewClips.map(clip => <option key={clip.id} value={clip.id} disabled={!clip.isActive}>{clip.name} · {clip.fileName} · Clip {clip.clipIndex + 1}{clip.isActive ? '' : ' (inactive)'}</option>)}
          </select>
          {previewLoading && <p role="status" className="mt-1 text-xs text-muted-foreground">Loading all animation choices…</p>}
          {previewLibraryError && <p role="alert" className="mt-1 text-xs text-destructive">{previewLibraryError}</p>}
          <p className="mt-1 text-xs text-muted-foreground">Preview only · Does not save Action assignments.</p>
        </section>
        <iframe ref={previewFrame} key={`${target}-${targetId}`} title={`${target === 'model' ? 'Model' : 'Character'} animation preview`} className="h-[clamp(22rem,50dvh,32rem)] w-full border-0 lg:min-h-0 lg:flex-1" src={`/threed/character-animation-preview?${target}Id=${targetId}`} />
      </aside>
      {!mapping ? <p role="status" className="p-3 text-sm text-muted-foreground">{error ? 'Assignments unavailable. Use Refresh assignments to retry.' : 'Loading assignments…'}</p> : <section className="admin-editor-panel flex min-h-0 min-w-0 flex-col rounded-lg border" aria-label="Animation action assignments">
        <div className="shrink-0 space-y-2 border-b bg-muted/30 px-3 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <h3 className="text-sm font-semibold">{target === 'model' ? 'Shared animation defaults' : 'Action mappings'}</h3>
            <ModelFieldHelp label="Animation mappings">Preview the clip for an action, then save each change separately. Check clips for either playback mode on the loaded rig. This choice affects the preview only.</ModelFieldHelp>
            <Badge variant="outline" className="mr-auto text-xs tabular-nums">{actionKeys.length} of {keys.length} actions</Badge>
            <label htmlFor={`mode-${target}-${targetId}`}>Check clips for</label>
            <select id={`mode-${target}-${targetId}`} className="h-8 rounded border bg-background px-2" value={mode}
              onChange={e => { setMode(e.target.value as PlaybackMode); if (preview?.mode) setPreview(null); }}>
              <option value="controlled">Controlled Character</option>
              <option value="garden">Autonomous Character</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label="Search Action Slots" placeholder="Search actions or resolved clips…" className="h-8 min-w-36 flex-1 text-xs" value={slotSearch} disabled={busy} onChange={event => setSlotSearch(event.target.value)} />
            <select aria-label="Filter Action Slots by category" className="h-8 max-w-full rounded border bg-background px-2 text-xs" value={slotCategory} disabled={busy} onChange={event => setSlotCategory(event.target.value)}><option value="">All action categories</option>{[...new Set(['Built-in Actions', ...(mapping.slots ?? []).map(slot => (slot.categoryName ?? 'Uncategorized')), ...(slotCategory ? [slotCategory] : [])])].map(group => <option key={group}>{group}</option>)}</select>
            <select aria-label="Filter by mapping or result" value={view} onChange={e => setView(e.target.value)}
              className="h-8 max-w-full rounded border bg-background px-2 text-xs">
              {views.map(([key, name]) => <option key={key} value={key}>{name} ({keys.filter(action => matches(action, key)).length})</option>)}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
            {dirtyCount > 0 && <button type="button" className="underline" onClick={() => { setSlotSearch(''); setSlotCategory(''); setView('changed'); }}>{dirtyCount} unsaved</button>}
            {report ? <span role="status">{Object.values(report).filter(result => result.name).length} actions resolve to a clip</span>
              : <span role="status">{current?.error ?? 'Checking clips on the linked rig…'}</span>}
            {(slotSearch || slotCategory || view !== 'all') && <button type="button" className="ml-auto underline" onClick={() => { setSlotSearch(''); setSlotCategory(''); setView('all'); }}>Clear filters</button>}
          </div>
          {report && Object.values(report).some(row => row.error) && <p role="alert" className="text-xs text-destructive">A saved mapping failed to load. Check Unavailable and repair the mapping before reloading the Scene.</p>}
        </div>
        <div className="@container min-h-0 divide-y lg:overflow-y-auto lg:overscroll-contain" role="region" aria-label="Action mapping rows" tabIndex={0}>
          {!actionKeys.length && <p className="p-2 text-sm text-muted-foreground">No Action Slots match these filters.</p>}
          {actionKeys.map(actionKey => {
            const slot = mapping.slots?.find(slot => slot.actionKey === actionKey);
            const { source, own, inherited, selected, result, disabled, unavailable, changed } = rows.get(actionKey)!;
            const saved = choice(own);
            const value = drafts[actionKey] ?? saved;
            const sourceName = source === 'character' ? 'Character mapping'
              : source === 'model' ? 'Model mapping' : source === 'unmapped' ? 'Unmapped' : 'App rules';
            const inheritedName = inherited?.mode === 'disabled' ? 'Disabled'
              : inherited?.animationId ? available.get(inherited.animationId)?.name ?? `Clip #${inherited.animationId}` : null;
            const storedClip = selected?.animationId ? available.get(selected.animationId) : undefined;
            const ruleKey = actionKey as AnimationActionKey;
            const names = ACTION_CANDIDATES[ruleKey];
            const alternatives = ACTION_FALLBACK[ruleKey];
            const isMovement = CONTROLLED_MOVEMENT_KEYS.includes(actionKey);
            const resolved = !changed && !disabled && result?.name;
            const previewId = value === 'inherit'
              ? (target === 'character' && inherited?.mode === 'assigned' ? inherited.animationId : null)
              : value === 'disabled' ? null : Number(value);
            const previewClip = previewId === null ? undefined : available.get(previewId);
            const canPreview = !!resolved || (!!previewClip?.isActive && (changed || (!disabled && !unavailable)));
            const options = [...available.values()].filter(clip => String(clip.id) === value || (clip.isActive && filteredIds.has(clip.id)));
            return <section key={actionKey} aria-label={slotName(actionKey)}
              className={`grid min-w-0 gap-2 border-l-2 px-3 py-2.5 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @3xl:gap-4 ${changed ? 'border-l-amber-500 bg-amber-500/5' : 'border-l-transparent hover:bg-muted/20'}`}>
              <div className="min-w-0 break-words">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <label className="text-sm font-semibold" htmlFor={`animation-${target}-${targetId}-${actionKey}`}>{slotName(actionKey)}</label>
                  {slot && <span className="text-xs text-muted-foreground">{slot.categoryName ?? 'Uncategorized'} · Animation only</span>}
                </div>
                <div aria-label="Saved mapping and clip" className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                  <span className={`rounded px-2 py-1 font-medium ${source === 'character' ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300' : source === 'model' ? 'bg-violet-500/15 text-violet-700 dark:text-violet-300' : 'bg-muted text-muted-foreground'}`}>{sourceName}</span>
                  {result?.rule === 'App Run substitution' && storedClip && <span>Saved {storedClip.name} →</span>}
                  {disabled ? <span>{slot?.isActive === false ? 'Slot disabled in Manage Slots' : 'Disabled'}</span>
                    : unavailable ? <span className={selected ? 'text-destructive' : 'text-muted-foreground'}>{result?.error ?? (selected ? 'Saved clip unavailable' : 'No matching clip')}</span>
                    : result?.name ? <>
                      <strong className="break-all font-medium">{result.name}</strong>
                      {result.rule !== 'Library' && <span className="text-muted-foreground">{result.rule}</span>}
                      {result.fallback && <span className="text-amber-700 dark:text-amber-300">Fallback to {label(result.fallback)}</span>}
                    </> : <span>{storedClip?.name ?? (slot ? 'No saved mapping' : current?.error ? 'Clip check unavailable' : 'Checking…')}</span>}
                </div>
                <details className="mt-1 text-xs text-muted-foreground">
                  <summary className="cursor-pointer">Rules for {slotName(actionKey)}</summary>
                  <div className="mt-1 space-y-1 break-words">
                    {selected && <p>Saved · {sourceName} · {selected.mode === 'disabled' ? 'Disabled' : storedClip ? `${storedClip.name} · ${storedClip.fileName} · Clip ${storedClip.clipIndex + 1}` : `Clip #${selected.animationId}`}</p>}
                    {own && inheritedName && <p>Inherit restores {inheritedName} from the linked Model.</p>}
                    {mode === 'controlled' && !isMovement ? <p>Controlled tasks require a clip named <code>{actionKey}</code>. Saving a Library mapping gives the clip this name.</p>
                      : names ? <>
                        <p>App name matches · {names.join(', ')}</p>
                        <p>Generic clip order · {ANIMATION_ORDER.indexOf(ruleKey) + 1}</p>
                        <p>Fallback order · {alternatives.map(label).join(' → ') || (mode === 'controlled' ? 'First available clip' : 'None')}</p>
                      </> : <p>The app looks for <code>{actionKey}</code> or a Model clip-name match.</p>}
                    {actionKey === 'run' && mode === 'controlled' && <p>When Run is missing, resolves to Idle, or duplicates Walk, the app tries Running.fbx. It requires the Pelvis, spine_01, Thigh_L, Thigh_R, calf_l, calf_r, Foot_L and Foot_R bones. Disabled blocks this substitution.</p>}
                    {selected && !disabled && !result && <p>Playback has yet to be checked on this rig.</p>}
                  </div>
                </details>
                {disabled && ['idle', 'walk', 'run'].includes(actionKey) && <p className="mt-1 text-xs text-amber-500">Disabling this locomotion action can leave the Character without its expected pose or movement animation.</p>}
              </div>
              <div className="min-w-0 space-y-1.5">
                <select id={`animation-${target}-${targetId}-${actionKey}`} className="h-8 w-full min-w-0 rounded-md border bg-background px-2 text-xs" disabled={busy || loading || !!libraryError} value={value} onChange={event => { setDrafts(previous => ({ ...previous, [actionKey]: event.target.value })); }}>
                  <option value="inherit">{inheritedName ? `Inherit Model mapping · ${inheritedName}` : slot ? 'No manual mapping' : 'Use built-in App rules'}</option>
                  <option value="disabled">Disabled</option>
                  {!['inherit', 'disabled'].includes(value) && !options.some(clip => String(clip.id) === value) && <option value={value} disabled>Selected clip #{value} — not in current choices</option>}
                  {options.map(clip => <option key={clip.id} value={clip.id} disabled={!clip.isActive}>{clip.name} · {clip.fileName} · Clip {clip.clipIndex + 1}{!clip.isActive ? ' (inactive)' : ''}</option>)}
                </select>
                <div className="admin-editor-actions">
                  <Button size="sm" variant="success" aria-label={`${saveLabel} · ${slotName(actionKey)}`} className="h-8 text-xs" disabled={busy || value === saved || loading || !!libraryError} onClick={() => void save(actionKey, value)}>{saveLabel}</Button>
                  {changed && <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={busy} onClick={() => setDrafts(previous => { const next = { ...previous }; delete next[actionKey]; return next; })}>Discard change</Button>}
                  <Button size="sm" variant="outline" className="h-8 text-xs" disabled={busy || loading || !!libraryError || !canPreview} aria-label={`Preview ${slotName(actionKey)}${changed ? ' draft' : ''}`} onClick={() => {
                    if (typeof window !== 'undefined' && window.matchMedia('(width < 64rem)').matches) {
                      previewPanel.current?.focus({ preventScroll: true });
                      previewPanel.current?.scrollIntoView({ block: 'start' });
                    }
                    if (resolved) setPreview({ actionKey, mode, revision: current?.revision, animationId: null, name: resolved });
                    else if (previewId !== null) setPreview({ actionKey, animationId: previewId });
                  }}>Preview animation</Button>
                  <span className="text-xs text-muted-foreground sm:ml-auto">{selected ? 'Included in presets' : 'Omitted from presets'}</span>
                </div>
                {changed && <p className="text-xs text-amber-700 dark:text-amber-300">Unsaved change · {value === 'inherit' && !inherited ? 'Save to check App rules again.' : canPreview ? 'Preview plays your selection. Save to update the mapping above.' : 'Save to update the mapping above.'}</p>}
              </div>
            </section>;
          })}
        </div>
      </section>}
    </div>
  </div>;
}
