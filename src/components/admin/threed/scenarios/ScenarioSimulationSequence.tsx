'use client';

import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';

type SimulationChoice = { id: number; name: string };

export function ScenarioSimulationSequence({ projectId, threedId, ids, parallelWithPrevious = [], onGroupingChange, onChange, revision }: {
  projectId: string;
  threedId: string;
  ids: number[];
  parallelWithPrevious?: number[];
  onGroupingChange?: (indices: number[]) => void;
  onChange: (ids: number[]) => void;
  revision: number;
}) {
  const [choices, setChoices] = useState<SimulationChoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setChoices([]);
    setError('');
    async function load() {
      const simulations: SimulationChoice[] = [];
      let offset = 0;
      while (true) {
        const params = new URLSearchParams({ projectId, threedId, offset: String(offset) });
        const response = await fetch(`/api/project/simulations?${params}`, { signal: controller.signal, cache: 'no-store' });
        const result = await response.json();
        if (!response.ok || !result.success || !Array.isArray(result.data)) throw new Error(result.error || 'Could not load runnable Simulations.');
        simulations.push(...result.data);
        offset += result.data.length;
        if (!result.data.length || offset >= result.pagination.total) break;
      }
      if (!controller.signal.aborted) setChoices(simulations);
    }
    load().catch(cause => {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load runnable Simulations.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [projectId, threedId, revision]);

  function move(from: number, to: number) {
    const next = [...ids];
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  }
  return <section aria-labelledby="scenario-sequence-heading" className="admin-editor-panel space-y-2 rounded-md border p-3">
    <h2 id="scenario-sequence-heading" className="text-xs font-semibold">Simulation sequence</h2>
    <ol className="list-decimal space-y-1 pl-6" aria-label="Ordered Simulations">
      {ids.map((id, index) => {
        const choice = choices.find(item => item.id === id);
        const name = choice?.name ?? `Simulation #${id}`;
        return <li key={`${index}-${id}`}>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-auto">{name}{!choice && !loading && !error && ' (unavailable)'}</span>
            <Button type="button" variant="outline" size="icon" className="size-7" aria-label={`Move step ${index + 1} up`} disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp className="size-3.5" /></Button>
            <Button type="button" variant="outline" size="icon" className="size-7" aria-label={`Move step ${index + 1} down`} disabled={index === ids.length - 1} onClick={() => move(index, index + 1)}><ArrowDown className="size-3.5" /></Button>
            <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Remove step ${index + 1}`} onClick={() => onChange(ids.filter((_, position) => position !== index))}><X className="size-3.5" /></Button>
          </div>
          {index > 0 && onGroupingChange && <label className="flex items-center gap-2 py-1 text-xs">
            <input type="checkbox" checked={parallelWithPrevious.includes(index)} onChange={event =>
              onGroupingChange(event.target.checked ? [...parallelWithPrevious, index].sort((a, b) => a - b)
                : parallelWithPrevious.filter(value => value !== index))} />
            Run with previous Simulation
          </label>}
        </li>;
      })}
    </ol>
    <Label htmlFor="scenario-add-simulation">Add Simulation to sequence</Label>
    <select id="scenario-add-simulation" value="" className="w-full rounded border bg-background p-2 text-xs" disabled={loading || !!error || !choices.length || ids.length >= 100}
      onChange={event => { if (event.target.value) onChange([...ids, Number(event.target.value)]); }}>
      <option value="">Choose a Simulation</option>
      {choices.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
    {loading && <p role="status">Loading runnable Simulations…</p>}
    {error && <p role="alert" className="text-destructive">{error}</p>}
    {!loading && !error && !choices.length && <p className="text-muted-foreground">This module has no runnable Simulations.</p>}
    {ids.length >= 100 && <p className="text-muted-foreground">The sequence contains the maximum of 100 steps.</p>}
  </section>;
}
