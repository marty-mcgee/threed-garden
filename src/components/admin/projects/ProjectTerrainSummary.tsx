'use client';

import { useEffect, useRef, useState } from 'react';
import { TerrainSummary } from '@/components/threed/terrains/TerrainSummary';
import { Button } from '@/components/ui/button';
import { parseProjectTerrainSurface, type ProjectTerrainSurface } from '@/libraries/services/threed/terrains/terrain-core';

type Assignment =
  | { status: 'idle' | 'loading' | 'unavailable' | 'failed' }
  | {
      status: 'loaded';
      surface: ProjectTerrainSurface | null;
    };

// ProjectConfigurations is keyed by Project and stays mounted across Setup tab changes.
export function ProjectTerrainSummary({ projectId }: { projectId: number }) {
  const [assignment, setAssignment] = useState<Assignment>({ status: 'idle' });
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), [projectId]);

  async function load() {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setAssignment({ status: 'loading' });
    try {
      const response = await fetch(`/api/map/threed?projectId=${projectId}&terrainOnly=true`, {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403 || response.status === 404) {
        setAssignment({ status: 'unavailable' });
        return;
      }
      if (!response.ok) throw new Error('Project Terrain request failed.');
      const result = await response.json();
      if (controller.signal.aborted) return;
      const context = result?.projectContext;
      if (result?.success !== true || context?.projectId !== projectId || context.terrain === undefined) {
        throw new Error('Invalid Project Terrain response.');
      }
      if (context.canEdit !== true) {
        setAssignment({ status: 'unavailable' });
        return;
      }
      const surface = parseProjectTerrainSurface(context.terrain);
      if (surface && !surface.placement.id) throw new Error('Missing Terrain placement ID.');
      setAssignment({
        status: 'loaded',
        surface,
      });
    } catch {
      if (!controller.signal.aborted) setAssignment({ status: 'failed' });
    } finally {
      pending.current = null;
    }
  }

  return <details className="min-w-0 space-y-2 border-t pt-2 text-xs" onToggle={event => {
    if (event.currentTarget.open && assignment.status === 'idle') void load();
  }}>
    <summary className="cursor-pointer py-1 text-sm font-semibold">
      Assigned Terrain <span className="ml-1 text-xs font-normal text-muted-foreground">Read-only</span>
    </summary>
    {assignment.status === 'loading' && <p role="status">Loading Terrain…</p>}
    {assignment.status === 'unavailable' && <p role="alert">This Project or its Terrain assignment is unavailable to this account.</p>}
    {assignment.status === 'failed' && <p role="alert" className="text-destructive">Could not load the saved Terrain assignment.</p>}
    {assignment.status === 'loaded' && (assignment.surface
      ? <TerrainSummary surface={assignment.surface} checkLatest label="Assigned" />
      : <p role="status">No active Terrain is assigned. Choose a Terrain in the Project Scene and use Save Project.</p>)}
    {/* Keep focus on the action through a failed read. The pending guard blocks repeat requests. */}
    <Button type="button" variant="outline" size="xs" aria-disabled={assignment.status === 'loading'}
      className="aria-disabled:cursor-wait aria-disabled:opacity-50" onClick={load}>
      {assignment.status === 'failed' || assignment.status === 'unavailable' ? 'Retry' : 'Reload Terrain'}
    </Button>
  </details>;
}
