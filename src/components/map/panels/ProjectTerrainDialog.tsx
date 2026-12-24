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
    <div className="threed-workspace-panel w-full max-w-2xl space-y-3 rounded-lg border bg-background p-4 shadow-xl">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Project Terrain</h2>
        <button type="button" onClick={onClose} aria-label="Close Terrain" className="rounded border px-2 py-1">Close</button>
      </div>
      <p className="text-xs text-muted-foreground">Choose a saved Terrain revision. Use in Project adds it to the Scene. Save Project keeps its placement.</p>
      <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
        <div className="space-y-2">
          <label className="block text-xs">Saved Terrain
            <select className="mt-1 w-full rounded border bg-background p-2" value={selectedId ?? ''} disabled={busy} onChange={event => {
              const id = Number(event.target.value);
              if (id) void selectSaved(id);
              else { setSelectedId(null); setSelectedRevision(null); setSelectedDefinition(null); }
            }}>
              <option value="">Choose Terrain</option>
              {items.map(item => <option key={item.id} value={item.id}>{item.name} · revision {item.id === selectedId ? selectedRevision ?? item.revision : item.revision}</option>)}
            </select>
          </label>
          {selectedId && <label className="block text-xs">Revision
            <select disabled={busy} className="ml-2 rounded border bg-background p-1" value={selectedRevision ?? ''}
              onChange={event => void selectSaved(selectedId, Number(event.target.value))}>
              {(revisions.length ? revisions : [selectedRevision]).map(value => <option key={value} value={value ?? ''}>{value}</option>)}
            </select>
          </label>}
          <a className="underline" href={'/admin/threed/terrains/' + (selectedId ?? 'new')} target="_blank" rel="noopener noreferrer">Manage in Admin Terrains</a>
          {modules.length > 1 && <label className="block text-xs">ThreeD Module
            <select className="mt-1 w-full rounded border bg-background p-2" value={moduleId} onChange={event => setModuleId(Number(event.target.value))}>
              {modules.map(module => <option key={module.id} value={module.id}>{module.name}</option>)}
            </select>
          </label>}
        </div>
        {selectedDefinition && <p className="text-xs">Saved grid {selectedDefinition.widthM} by {selectedDefinition.lengthM} m
          {selectedDefinition.appearance.site?.perimeter && ' with aligned perimeter'}</p>}
      </div>
      {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="rounded bg-green-700 px-3 py-2 text-sm text-white disabled:opacity-50" disabled={busy || !moduleId || !selectedItem || !selectedId || !selectedRevision || !selectedDefinition} onClick={() => void attach()}>{busy ? 'Working…' : 'Use in Project'}</button>
        {surface && <button type="button" className="rounded border px-3 py-2 text-sm" disabled={busy} onClick={() => { onChange(null); onClose(); }}>Remove active Terrain</button>}
      </div>
    </div>
  </div>;
}
