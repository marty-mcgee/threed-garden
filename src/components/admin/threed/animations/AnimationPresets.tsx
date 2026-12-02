'use client';
import { EntityAlbumsSection } from '../multimedia/EntityAlbumsSection';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { AnimationActionSlot } from '@/libraries/services/threed/animations/action-slots';
import type { Assignment } from '@/libraries/services/threed/animations/contracts';

type Preset = { id: number; name: string; description: string | null; revision: number };
type Clip = { id: number; name: string; isActive?: boolean };
type Review = { reviewToken: string; animations: Clip[]; review: (Assignment & { current: Assignment | null; source: string; outcome: string })[] };

function mappingName(row: Assignment, clips: Clip[]) {
  if (row.mode === 'disabled') return 'Disabled';
  const clip = clips.find(item => item.id === row.animationId);
  return clip ? `${clip.name} (#${clip.id})${clip.isActive === false ? ' · inactive' : ''}` : `Clip #${row.animationId}`;
}
async function request(url: string, method = 'GET', body?: unknown) {
  const response = await fetch(url, { method, cache: 'no-store', ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) });
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.error || 'Preset request failed');
  return result.data;
}
export function AnimationPresets({ target, targetId, assignments, inherited, dirty, disabled, onBusyChange, onApplied, slots = [], animations = [], modelId }: {
  animations?: Clip[]; modelId?: number | null;
  slots?: AnimationActionSlot[]; target: string; targetId: number; assignments: Assignment[]; inherited: Assignment[]; dirty: boolean; disabled: boolean; onBusyChange: (busy: boolean) => void; onApplied: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [presets, setPresets] = useState<Preset[]>([]), [selected, setSelected] = useState('');
  const [name, setName] = useState('Farmer Actions'), [strategy, setStrategy] = useState('fill');
  const [review, setReview] = useState<Review | null>(null);
  const current = presets.find(row => row.id === Number(selected));
  async function run(operation: () => Promise<void>) { setBusy(true); onBusyChange(true); setMessage(''); try { await operation(); } catch (e) { setMessage(e instanceof Error ? e.message : 'Preset request failed'); } finally { setBusy(false); onBusyChange(false); } }
  async function refresh() { setPresets(await request('/api/threed/animation-presets')); setReview(null); }
  const rows = [...new Map([...inherited, ...assignments].map(row => [row.actionKey, { actionKey: row.actionKey, mode: row.mode, animationId: row.animationId }])).values()];
  const ownActions = new Set(assignments.map(row => row.actionKey));
  const destination = target === 'character' ? 'Character' : 'Model';
  const ownSource = `${destination} mapping · #${targetId}`;
  const inheritedSource = modelId ? `Model mapping · #${modelId}` : 'Model mapping';
  const actionName = (key: string) => slots.find(slot => slot.actionKey === key)?.name ?? key.replace(/([a-z])([A-Z])/g, '$1 $2');
  const payload = { presetId: Number(selected), target, targetId, strategy };
  return <section className="min-w-0 max-w-full shrink-0 text-xs">
    <Button size="sm" variant="outline" aria-expanded={open} disabled={busy || disabled} onClick={() => { setOpen(!open); if (!open) void run(refresh); }}>Animation Mapping Presets</Button>
    {open && <div className="mt-2 max-h-[45dvh] space-y-2 overflow-auto rounded-md border p-3">
      <h3 className="font-semibold">Copy mappings from {destination} #{targetId}</h3>
      <p>{target === 'character' ? 'The preset copies each saved Character mapping. For other Actions it uses the linked Model mapping.' : 'The preset copies saved Model mappings.'} This includes Disabled.</p>
      <p className="text-muted-foreground">The preset omits built-in App rules and copies references to Library clips. Playback depends on the destination’s Model, rig and available clips.</p>
      {rows.length > 0 ? <details open>
        <summary className="cursor-pointer font-medium">Mappings to copy ({rows.length})</summary>
        <div className="mt-1 max-h-36 overflow-auto rounded border">
          <table aria-label="Mappings to copy" className="w-full text-left [&_td]:px-2 [&_td]:py-1 [&_th]:p-2">
            <thead className="sticky top-0 bg-background"><tr><th>Action</th><th>Source</th><th>Preset mapping</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.actionKey} className="border-t">
              <td>{actionName(row.actionKey)}</td>
              <td>{ownActions.has(row.actionKey) ? ownSource : inheritedSource}</td>
              <td>{mappingName(row, animations)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details> : <p>To create a preset, save an Action with a Library clip or choose Disabled and save.</p>}
      {dirty && <p className="text-amber-500">Save or discard your changed action selections before using presets.</p>}
      <fieldset disabled={busy || disabled || dirty} className="min-w-0 space-y-2">
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Preset name" value={name} maxLength={120} onChange={e => setName(e.target.value)} className="h-8 max-w-xs text-xs" />
          <Button variant="success" size="sm" disabled={!rows.length || !name.trim()} onClick={() => void run(async () => { const saved = await request('/api/threed/animation-presets', 'POST', { name, entries: rows }); await refresh(); setSelected(String(saved.id)); setMessage('Preset saved.'); })}>Save Mappings as Preset</Button>
        </div>
        <h3 className="border-t pt-2 font-semibold">Apply a preset to {destination} #{targetId}</h3>
        <p className="text-muted-foreground">To copy to another Character or Model, open its Animation Mapping Presets and select your preset. Applying creates independent mappings on that destination.</p>
        <div className="flex flex-wrap gap-2">
          <select aria-label="Animation preset" className="h-8 min-w-48 max-w-full rounded border bg-background px-2" value={selected} onChange={e => { setSelected(e.target.value); setName(presets.find(p => p.id === Number(e.target.value))?.name ?? 'Farmer Actions'); setReview(null); }}><option value="">Choose preset…</option>{presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
          <select aria-label="Preset application mode" className="h-8 max-w-full rounded border bg-background px-2" value={strategy} onChange={e => { setStrategy(e.target.value); setReview(null); }}><option value="fill">Fill unmapped Actions (merge)</option><option value="replace">Replace matching Actions</option></select>
        </div>
        <p>{strategy === 'fill'
          ? 'Merge fills Actions without a saved mapping. It skips mapped Actions, including inherited mappings and Disabled.'
          : `Replace writes a ${destination} mapping for each Action in the preset, including Disabled. It affects only those Actions.`}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={!current} onClick={() => void run(async () => setReview(await request('/api/threed/animation-presets/apply', 'POST', payload)))}>Review Apply Preset</Button>
          <Button size="sm" variant="outline" disabled={!current || !rows.length} onClick={() => { if (current && confirm(`Replace the saved entries in “${current.name}” with these saved mappings?`)) void run(async () => { await request('/api/threed/animation-presets', 'PUT', { id: current.id, revision: current.revision, name: name.trim() || current.name, description: current.description, entries: rows }); await refresh(); setMessage('Preset updated. Previously applied assignments are unchanged.'); }); }}>Update selected preset</Button>
          <Button size="sm" variant="outline" disabled={!current} onClick={() => { if (current && confirm(`Delete preset “${current.name}”? Applied assignments remain.`)) void run(async () => { await request(`/api/threed/animation-presets?id=${current.id}&revision=${current.revision}`, 'DELETE'); await refresh(); setSelected(''); }); }}>Delete preset</Button>
        </div>
        {current && <EntityAlbumsSection key={current.id} moduleType="animation_preset" entityId={current.id} entityName={current.name} disabled={busy || disabled || dirty} />}
        {review && <div className="max-h-64 overflow-auto rounded border p-2">
          <table className="w-full text-left"><thead><tr><th>Action</th><th>Current mapping</th><th>Preset mapping</th><th>Result</th></tr></thead><tbody>{review.review.map(row => {
            const source = row.source === 'inherited' ? inheritedSource : ownSource;
            return <tr key={row.actionKey} className="border-t">
              <td className="py-1">{actionName(row.actionKey)}</td>
              <td>{row.current ? `${source} · ${mappingName(row.current, review.animations)}` : 'No saved mapping'}</td>
              <td>{mappingName(row, review.animations)}</td>
              <td>{row.outcome === 'conflict' ? 'Clip unavailable' : row.outcome === 'skip' ? 'Skip' : 'Apply'}</td>
            </tr>;
          })}</tbody></table>
          <Button size="sm" className="mt-2" disabled={review.review.some(r => r.outcome === 'conflict') || !review.review.some(r => r.outcome === 'apply')} onClick={() => void run(async () => { await request('/api/threed/animation-presets/apply', 'POST', { ...payload, reviewToken: review.reviewToken }); setReview(null); await onApplied(); setMessage('Preset applied. Reload the Scene to use saved mappings.'); })}>Apply reviewed mappings</Button>
        </div>}
      </fieldset>
    </div>}
    {message && <p role="status" className="mt-2">{message}</p>}
  </section>;
}
