'use client';

import { useEffect, useState } from 'react';

import { parseTerrainDefinition, type ProjectTerrainSurface, type TerrainDefinition } from '@/libraries/services/threed/terrains/terrain-core';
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
  onChange: (surface: ProjectTerrainSurface | null) => void;
  onClose: () => void;
}

async function readSavedTerrain(id: number) {
  const response = await fetch(`/api/threed/terrains?id=${id}`, { cache: 'no-store' });
  const result = await response.json();
  if (!response.ok || !result.success || result.data?.id !== id) throw new Error(result.error || 'Could not load Terrain.');
  const terrain = result.data as { name: string; revisions: Array<TerrainDefinition & { revision: number }> };
  if (!terrain.revisions[0]) throw new Error('Terrain has no saved revision.');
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

function TerrainPicker({ projectId, modules, surface, onChange, onClose }: Props) {
  const [items, setItems] = useState<TerrainListItem[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [selectedRevision, setSelectedRevision] = useState<number | null>(null);
  const [selectedDefinition, setSelectedDefinition] = useState<TerrainDefinition | null>(null);
  const [revisions, setRevisions] = useState<number[]>([]);
  const [moduleId, setModuleId] = useState(modules[0]?.id ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setModuleId(surface?.placement.threedId ?? modules[0]?.id ?? 0);
    setSelectedId(surface?.placement.terrainId ?? null);
    setSelectedRevision(surface?.placement.terrainRevision ?? null);
    setSelectedDefinition(surface?.definition ?? null);
    setError('');
    setBusy(true);
    void readTerrainList()
      .then(async owned => {
        if (!active) return;
        setItems(owned);
        const pinnedId = surface?.placement.terrainId;
        if (!pinnedId) return;
        const terrain = await readSavedTerrain(pinnedId);
        if (!active) return;
        setRevisions(terrain.revisions.map(item => item.revision));
        if (!owned.some(item => item.id === pinnedId)) setItems([...owned, {
          id: pinnedId,
          name: terrain.name,
          revision: terrain.revisions[0].revision,
        }]);
      })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load Terrains.'); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [projectId, modules, surface]);

  const selectedItem = items.find(item => item.id === selectedId);
  async function previewSaved(id: number, revision?: number) {
    const terrain = await readSavedTerrain(id);
    const latest = terrain.revisions[0].revision;
    const shown = revision === undefined ? terrain.revisions[0] : terrain.revisions.find(item => item.revision === revision);
    if (!shown) throw new Error('Could not load the requested Terrain revision.');
    const definition = parseTerrainDefinition(shown);
    const item = {
      id,
      name: terrain.name,
      revision: latest,
    };
    setItems(current => current.some(entry => entry.id === id)
      ? current.map(entry => entry.id === id ? item : entry)
      : [item, ...current]);
    setSelectedId(id);
    setRevisions(terrain.revisions.map(item => item.revision));
    setSelectedRevision(shown.revision);
    setSelectedDefinition(definition);
  }

  async function selectSaved(id: number, revision?: number) {
    setBusy(true);
    setError('');
    try {
      await previewSaved(id, revision);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load Terrain.');
    } finally {
      setBusy(false);
    }
  }

  async function attach() {
    if (!moduleId) return;
    setBusy(true);
    setError('');
    try {
      const id = selectedId;
      const definition = selectedDefinition;
      const revision = selectedRevision;
      if (!id || !revision || !definition || !selectedItem) throw new Error('Select a saved Terrain first.');
      const terrainName = selectedItem.name;
      const site = definition.appearance.site ?? (surface?.placement.terrainId === id ? surface.placement : undefined);
      const check = await fetch(`/api/project/assets?projectId=${projectId}&moduleId=${moduleId}&assetType=threed_terrains&assetId=${id}&checkAssignment=true`, { cache: 'no-store' });
      const assignment = await check.json();
      if (!check.ok || !assignment.success) throw new Error(assignment.error || 'Could not check Terrain assignment.');
      if (!assignment.assigned) {
        const response = await fetch('/api/project/assets', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ projectId, moduleId, moduleType: 'threed', assetType: 'threed_terrains', assetId: id }),
        });
        const result = await response.json();
        if (!response.ok || !result.success) throw new Error(result.error || 'Could not assign Terrain to this Project.');
      }
      onChange({
        name: terrainName,
        definition,
        placement: {
          id: surface?.placement.id ?? null,
          threedId: moduleId,
          terrainId: id!,
          terrainRevision: revision,
          centerXM: site?.centerXM ?? 0,
          centerZM: site?.centerZM ?? 0,
          rotationYDeg: site?.rotationYDeg ?? 0,
          scale: site?.scale ?? 1,
        },
      });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not attach Terrain.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="fixed inset-0 z-[2200] flex items-center justify-center bg-black/70 p-3" role="dialog" aria-modal="true" aria-label="Project Terrain">
    <div className="threed-workspace-panel project-setup-dialog flex max-h-full w-full max-w-2xl flex-col overflow-y-auto overscroll-contain border bg-background shadow-xl">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-2">
        <h2 className="text-lg font-semibold">Project Terrain</h2>
        <button type="button" onClick={onClose} aria-label="Close Terrain" className="rounded-md border px-3 py-1.5 text-sm font-medium hover:bg-muted">Close</button>
      </header>
      <div className="project-setup-body min-h-24 space-y-3 overflow-y-auto overscroll-contain p-4 text-sm">
        <p className="leading-relaxed text-muted-foreground">Choose a saved Terrain revision. Use in Project adds it to the Scene. Save Project keeps its placement.</p>
        <fieldset className="project-setup-panel">
          <legend className="project-setup-legend">
            <label htmlFor="project-saved-terrain">Saved Terrain</label>
          </legend>
          <div className="grid items-center gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
            <select id="project-saved-terrain" className="project-setup-field" value={selectedId ?? ''} disabled={busy} onChange={event => {
              const id = Number(event.target.value);
              if (id) void selectSaved(id);
              else { setSelectedId(null); setSelectedRevision(null); setSelectedDefinition(null); }
            }}>
              <option value="">Choose Terrain</option>
              {items.map(item => <option key={item.id} value={item.id}>{item.name} · revision {item.id === selectedId ? selectedRevision ?? item.revision : item.revision}</option>)}
            </select>
            {selectedId && <label className="flex min-w-0 items-center gap-2 font-medium">Revision
              <select disabled={busy} className="project-setup-field flex-1 sm:w-24 sm:flex-none" value={selectedRevision ?? ''}
                onChange={event => void selectSaved(selectedId, Number(event.target.value))}>
                {(revisions.length ? revisions : [selectedRevision]).map(value => <option key={value} value={value ?? ''}>{value}</option>)}
              </select>
            </label>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a className="inline-flex items-center font-medium text-violet-700 underline underline-offset-2 dark:text-violet-300" href={'/admin/threed/terrains/' + (selectedId ?? 'new')} target="_blank" rel="noopener noreferrer">Manage in Admin Terrains</a>
            {selectedDefinition && <p className="text-xs text-muted-foreground tabular-nums">Saved grid {selectedDefinition.widthM} by {selectedDefinition.lengthM} m
              {selectedDefinition.appearance.site?.perimeter && ' with aligned perimeter'}</p>}
          </div>
          {modules.length > 1 && <label className="block min-w-0 border-t pt-2 font-medium">ThreeD Module
            <select className="project-setup-field mt-1" value={moduleId} onChange={event => setModuleId(Number(event.target.value))}>
              {modules.map(module => <option key={module.id} value={module.id}>{module.name}</option>)}
            </select>
          </label>}
        </fieldset>
        {error && <p role="alert" className="project-setup-error">{error}</p>}
      </div>
      <footer className="project-setup-actions flex flex-wrap gap-2 px-4 py-3">
        <button type="button" className="min-h-9 w-full rounded-md bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 disabled:bg-muted disabled:text-muted-foreground sm:w-auto" disabled={busy || !moduleId || !selectedItem || !selectedId || !selectedRevision || !selectedDefinition} onClick={() => void attach()}>{busy ? 'Working…' : 'Use in Project'}</button>
        {surface && <button type="button" className="min-h-9 w-full rounded-md border border-destructive/30 bg-background px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50 sm:w-auto" disabled={busy} onClick={() => { onChange(null); onClose(); }}>Remove active Terrain</button>}
      </footer>
    </div>
  </div>;
}
