'use client';

import { useEffect, useRef, useState } from 'react';

import { TerrainRemovalAction } from '@/components/threed/terrains/TerrainRemovalAction';
import { TerrainSummary } from '@/components/threed/terrains/TerrainSummary';
import type { ProjectGroundMapTransform } from '@/libraries/services/threed/ground-maps/project-ground-map-core';
import {
  legacyTerrainSite,
  parseTerrainDefinition,
  type ProjectTerrainSurface,
  type TerrainDefinition,
} from '@/libraries/services/threed/terrains/terrain-core';

interface TerrainListItem {
  id: number;
  name: string;
  revision: number;
}

interface Props {
  open: boolean;
  projectId: number;
  modules: Array<{ id: number; name: string }>;
  surface: ProjectTerrainSurface | null;
  savedSurface?: ProjectTerrainSurface | null;
  groundMap?: ProjectGroundMapTransform;
  metersPerSceneUnit?: number;
  saving?: boolean;
  onChange: (surface: ProjectTerrainSurface | null) => void;
  onClose: () => void;
}

async function readSavedTerrain(id: number) {
  const response = await fetch(`/api/threed/terrains?id=${id}`, { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok || !result.success || result.data?.id !== id) throw new Error(result.error || 'Could not load Terrain.');
  const terrain = result.data as { id: number; name: string; revisions: Array<TerrainDefinition & { revision: number }> };
  if (typeof terrain.name !== 'string' || !Array.isArray(terrain.revisions) || !terrain.revisions.length
    || terrain.revisions.some(item => !Number.isSafeInteger(item?.revision) || item.revision <= 0)) throw new Error('Terrain has no saved revision.');
  return terrain;
}

async function readTerrainList(): Promise<TerrainListItem[]> {
  const response = await fetch('/api/threed/terrains', { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || 'Could not load Terrains.');
  return result.data;
}

export function ProjectTerrainDialog(props: Props) {
  return props.open ? <TerrainPicker key={props.projectId} {...props} /> : null;
}

function TerrainPicker({ projectId, modules, surface, savedSurface = surface, groundMap, metersPerSceneUnit, saving, onChange, onClose }: Props) {
  const [items, setItems] = useState<TerrainListItem[]>([]);
  const [record, setRecord] = useState<Awaited<ReturnType<typeof readSavedTerrain>> | null>(null);
  const [selected, setSelected] = useState<ProjectTerrainSurface | null>(surface);
  const [moduleId, setModuleId] = useState(surface?.placement.threedId ?? savedSurface?.placement.threedId ?? modules[0]?.id ?? 0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState<{
    selection: ProjectTerrainSurface | null;
    cached?: typeof record;
  }>();
  const closeButton = useRef<HTMLButtonElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const generation = useRef(0);
  const selectedId = selected?.placement.terrainId;
  const selectedRevision = selected?.placement.terrainRevision;
  const active = surface ?? savedSurface;
  const latest = record?.id === selectedId ? record?.revisions[0]?.revision : undefined;
  const comparing = Boolean(selected && savedSurface && (
    selectedId !== savedSurface.placement.terrainId || selectedRevision !== savedSurface.placement.terrainRevision
  ));
  const locked = busy || !!saving;
  useEffect(() => {
    const previous = document.activeElement;
    closeButton.current?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    if (locked) return;
    // Returning from Admin may reveal a newer revision. Keep the user's exact preview.
    function refresh() {
      setReload({
        selection: selected,
        cached: record,
      });
    }
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [locked, selected, record]);

  useEffect(() => {
    const token = ++generation.current;
    setBusy(true);
    setError('');
    async function open() {
      try {
        const owned = await readTerrainList();
        if (token !== generation.current) return;
        setItems(owned);
        const selection = reload ? reload.selection : active;
        if (selection) {
          const id = selection.placement.terrainId;
          const cached = reload?.cached;
          const item = owned.find(row => row.id === id);
          const terrain = cached?.id === id && item?.revision === cached.revisions[0].revision && item.name === cached.name
            ? cached
            : await readSavedTerrain(id);
          if (token !== generation.current) return;
          if (!terrain.revisions.some(row => row.revision === selection.placement.terrainRevision)) {
            throw new Error('The assigned Terrain revision is unavailable.');
          }
          setRecord(terrain);
          setSelected(selection.name === terrain.name ? selection : {
            ...selection,
            name: terrain.name,
          });
          setItems([{
            id,
            name: terrain.name,
            revision: terrain.revisions[0].revision,
          }, ...owned.filter(item => item.id !== id)]);
        } else {
          setSelected(null);
          setRecord(null);
        }
      } catch (cause) {
        if (token === generation.current) setError(cause instanceof Error ? cause.message : 'Could not load Terrains.');
      } finally {
        if (token === generation.current) setBusy(false);
      }
    }
    void open();
    return () => { generation.current++; };
  }, [projectId, active, reload]);

  async function selectSaved(id: number, revision?: number, focusPreview = false) {
    const token = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const terrain = record?.id === id ? record : await readSavedTerrain(id);
      if (token !== generation.current) return;
      const shown = revision === undefined ? terrain.revisions[0] : terrain.revisions.find(item => item.revision === revision);
      if (!shown) throw new Error('Could not load the requested Terrain revision.');
      // Retain the map projection of an older pinned Project when returning to that exact revision.
      const previous = [savedSurface, surface].find(value => value?.placement.terrainId === id
        && value.placement.terrainRevision === shown.revision);
      const definition = previous?.definition ?? parseTerrainDefinition(shown);
      const fallback = [savedSurface, surface].find(value => value?.placement.terrainId === id);
      const site = definition.appearance.site ?? fallback?.placement;
      const placement = {
        id: active?.placement.id ?? null,
        threedId: moduleId,
        terrainId: id,
        terrainRevision: shown.revision,
        centerXM: site?.centerXM ?? 0,
        centerZM: site?.centerZM ?? 0,
        rotationYDeg: site?.rotationYDeg ?? 0,
        scale: site?.scale ?? 1,
      };
      const legacySite = legacyTerrainSite(placement, definition.appearance, groundMap, metersPerSceneUnit ?? 0);
      setSelected({
        name: terrain.name,
        definition: legacySite ? {
          ...definition,
          appearance: {
            ...definition.appearance,
            site: legacySite,
          },
        } : definition,
        placement,
      });
      setRecord(terrain);
      if (focusPreview) requestAnimationFrame(() => {
        if (token !== generation.current) return;
        preview.current?.focus({ preventScroll: true });
        preview.current?.scrollIntoView({ block: 'start' });
      });
    } catch (cause) {
      if (token === generation.current) setError(cause instanceof Error ? cause.message : 'Could not load Terrain.');
    } finally {
      if (token === generation.current) setBusy(false);
    }
  }

  async function attach() {
    if (locked || !moduleId || !selected || !selectedId || !latest) return;
    const token = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const id = selectedId;
      const check = await fetch(`/api/project/assets?projectId=${projectId}&moduleId=${moduleId}&assetType=threed_terrains&assetId=${id}&checkAssignment=true`, { cache: 'no-store' });
      const assignment = await check.json();
      if (token !== generation.current) return;
      if (!check.ok || !assignment.success || typeof assignment.assigned !== 'boolean') throw new Error(assignment.error || 'Could not check Terrain assignment.');
      if (!assignment.assigned) {
        const response = await fetch('/api/project/assets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            projectId,
            moduleId,
            moduleType: 'threed',
            assetType: 'threed_terrains',
            assetId: id,
          }),
        });
        const result = await response.json();
        if (token !== generation.current) return;
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not assign Terrain to this Project.');
      }
      onChange({
        ...selected,
        placement: {
          ...selected.placement,
          threedId: moduleId,
        },
      });
      onClose();
    } catch (cause) {
      if (token === generation.current) setError(cause instanceof Error ? cause.message : 'Could not attach Terrain.');
    } finally {
      if (token === generation.current) setBusy(false);
    }
  }

  return <div className="fixed inset-0 z-[2200] flex items-center justify-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label="Project Terrain"
    onKeyDown={event => {
      if (!event.currentTarget.contains(event.target as Node)) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
      if (event.key !== 'Tab') return;
      const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:enabled,select:enabled,a[href],summary,[tabindex="0"]'));
      const first = controls[0];
      const last = controls.at(-1);
      if (event.target === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }}>
    <div className="threed-workspace-panel project-setup-dialog flex max-h-full w-full max-w-3xl flex-col overflow-y-auto overscroll-contain border bg-background shadow-xl">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2">
        <h2 className="text-lg font-semibold">Project Terrain</h2>
        <button ref={closeButton} type="button" onClick={onClose} aria-label="Close Terrain" className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted">Close</button>
      </header>
      <div className="project-setup-body min-h-24 space-y-3 overflow-y-auto overscroll-contain p-4 text-sm">
        <p className="leading-relaxed text-muted-foreground">Preview a revision here. Use in Project adds it to the Scene. Save Project keeps the placement and revision.</p>
        <fieldset className="project-setup-panel">
          <legend className="project-setup-legend">
            <label htmlFor="project-saved-terrain">Saved Terrain</label>
          </legend>
          <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <select id="project-saved-terrain" className="project-setup-field" value={selectedId ?? ''} disabled={locked} onChange={event => {
              const id = Number(event.target.value);
              if (id) void selectSaved(id);
              else setSelected(null);
            }}>
              <option value="">Choose Terrain</option>
              {items.map(item => <option key={item.id} value={item.id}>{item.name} #{item.id} · latest {item.id === selectedId ? latest ?? item.revision : item.revision}</option>)}
            </select>
            {selectedId && <label className="flex min-w-0 items-center gap-2 font-medium">Revision
              <select disabled={locked} className="project-setup-field flex-1 sm:w-24 sm:flex-none" value={selectedRevision ?? ''}
                onChange={event => void selectSaved(selectedId, Number(event.target.value))}>
                {(record?.id === selectedId ? record.revisions.map(row => row.revision) : [selectedRevision]).map(value => <option key={value} value={value ?? ''}>{value}</option>)}
              </select>
            </label>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a className="inline-flex items-center font-medium text-violet-700 underline underline-offset-2 dark:text-violet-300" href={'/admin/threed/terrains/' + (selectedId ?? 'new')} target="_blank" rel="noopener noreferrer">Manage in Admin Terrains</a>
            {selectedId && latest && selectedRevision && latest > selectedRevision &&
              <button type="button" className="rounded-md border px-2 py-1 text-xs font-medium hover:bg-muted" disabled={locked}
                onClick={() => void selectSaved(selectedId, latest, true)}>Preview latest · Revision {latest}</button>}
          </div>
          {modules.length > 1 && <label className="block min-w-0 border-t pt-2 font-medium">ThreeD Module
            <select disabled={locked} className="project-setup-field mt-1" value={moduleId} onChange={event => setModuleId(Number(event.target.value))}>
              {modules.map(module => <option key={module.id} value={module.id}>{module.name}</option>)}
            </select>
          </label>}
        </fieldset>
        {error && <div role="alert" className="project-setup-error">
          {error}
          <button type="button" className="ml-2 underline" disabled={locked} onClick={() => setReload({ selection: selected })}>Reload Terrains</button>
        </div>}
        {selected && latest && <div className={comparing ? 'project-terrain-comparison grid gap-3 sm:grid-cols-2' : ''}>
          {comparing && savedSurface && <div className="min-w-0 rounded-xl border p-3">
            <TerrainSummary surface={savedSurface} label="Saved in Project" latestRevision={selectedId === savedSurface.placement.terrainId ? latest : undefined} />
          </div>}
          <div ref={preview} tabIndex={-1} className={comparing ? 'min-w-0 scroll-mt-2 rounded-xl border border-cyan-600/60 bg-cyan-500/5 p-3' : 'mx-auto max-w-md rounded-xl border p-3'}>
            <TerrainSummary surface={selected} label={comparing || moduleId !== savedSurface?.placement.threedId ? 'Preview' : 'Saved in Project'} latestRevision={latest} />
          </div>
        </div>}
      </div>
      <footer className="project-setup-actions flex flex-wrap gap-2 px-4 py-3">
        <button type="button" className="min-h-9 w-full rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:bg-muted disabled:text-muted-foreground sm:w-auto" disabled={locked || !moduleId || !selected || !latest} onClick={() => void attach()}>{busy ? 'Working…' : 'Use in Project'}</button>
        {surface && <TerrainRemovalAction disabled={locked} onRemove={() => { onChange(null); onClose(); }} className="min-h-9 w-full rounded-md border border-destructive/30 bg-background px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50 sm:w-auto" />}
      </footer>
    </div>
  </div>;
}
