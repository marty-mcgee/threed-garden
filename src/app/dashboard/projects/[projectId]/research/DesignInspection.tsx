'use client'

import { useState } from 'react'
import { Ruler } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { METRES_PER_INCH } from '@/libraries/services/threed/scene-units'
import type { InspectionKind } from '@/libraries/services/threed/design/inspect-saved-design'
import { inspect } from './inspect'
import { ObjectResearch } from './ObjectResearch'

const topics = {
  door: {
    label: 'Doors',
    question: 'How much clear passage remains with the door open? Check the installed frame, hardware and approach space.',
  },
  window: {
    label: 'Windows',
    question: 'Which room does this serve? Check the actual openable area and sill height above the finished floor.',
  },
  stairs: {
    label: 'Stairs',
    question: 'What is the clear width between obstructions? Check headroom, landings, handrails and guards along the flight.',
  },
}

const messages = {
  unavailable: 'This Project is unavailable. Check your access and try again.',
  empty: 'This Project has no saved Design. Save your Design in the Project before inspecting it.',
  invalid: 'The saved Design could not be validated. No measurements are shown.',
  failed: 'Could not load the saved Design. Try inspecting again.',
}

type Result = Awaited<ReturnType<typeof inspect>> | { status: 'failed' }

export function DesignInspection({ projectId }: { projectId: number }) {
  const [kind, choose] = useState<InspectionKind>('door')
  const [result, show] = useState<Result>()
  const [busy, loading] = useState(false)
  const [selected, select] = useState('')
  const [linkedOnly, filter] = useState(false)
  const [saving, setSaving] = useState(false)
  const topic = topics[kind]
  const links = result?.status === 'ready' ? result.links : null
  const items = result?.status === 'ready' ? result.items.filter(entry =>
    !linkedOnly || links?.some(link => link.objectId === entry.id)) : []
  const item = items.find(entry => entry.id === selected) ?? items[0]
  async function load() {
    loading(true)
    filter(false)
    show(undefined)
    try {
      const response = await inspect(projectId, kind)
      show(response)
      if (response.status === 'ready') select(response.items[0]?.id ?? '')
    } catch {
      show({ status: 'failed' })
    } finally {
      loading(false)
    }
  }
  return <section className="space-y-3 rounded-xl border bg-card p-4 text-sm">
    <h2 className="flex items-center gap-2 text-lg font-semibold">
      <Ruler className="size-5 text-emerald-700 dark:text-emerald-300" aria-hidden /> Saved Design measurements
    </h2>
    <p>Optional, read-only inspection of the last Project save. Unsaved edits are excluded. Measurements do not establish compliance.</p>
    <div className="flex flex-wrap items-center gap-2">
      <select aria-label="Object type" disabled={busy || saving} className="rounded-md border bg-background p-2" value={kind}
        onChange={event => {
          choose(event.target.value as InspectionKind)
          show(undefined)
        }}>
        {Object.entries(topics).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
      </select>
      <Button variant={item ? 'outline' : 'success'} disabled={busy || saving} onClick={load}>{busy ? 'Inspecting…' : 'Inspect Saved Design'}</Button>
      {result && <Button variant="ghost" disabled={saving} onClick={() => show(undefined)}>Clear</Button>}
    </div>
    <div role="status">
      {result?.status === 'ready' ? <>
        <p>{topic.label} · {result.items.length} found{result.updated && ' · Project updated ' + result.updated}</p>
        {!result.items.length && <p>No matching architectural objects. Catalog Models are excluded.</p>}
      </> : result && messages[result.status]}
    </div>
    {!!links?.length && <label className="block"><input type="checkbox" checked={linkedOnly} disabled={saving}
      onChange={event => filter(event.target.checked)} /> Show only objects with linked questions</label>}
    {result?.status === 'ready' && links?.some(link => !result.items.some(entry => entry.id === link.objectId)) &&
      <p role="status">Some linked objects are missing from this saved Design. Their links have not been reassigned.</p>}
    {result?.status === 'ready' && item && <div className="space-y-3 rounded-lg border bg-muted/30 p-3">
      <select className="w-full min-w-0 rounded-md border bg-background p-2" aria-label="Saved object" disabled={saving} value={item.id}
        onChange={event => select(event.target.value)}>
        {items.map(entry => <option key={entry.id} value={entry.id}>
          {[entry.level, entry.name, entry.id].filter(Boolean).join(' · ')}
          {links?.some(link => link.objectId === entry.id) ? ' · Linked' : ''}
        </option>)}
      </select>
      <dl className="grid gap-3 sm:grid-cols-2">
        {item.count !== null && <div><dt>Steps</dt><dd className="font-semibold">{item.count}</dd></div>}
        {item.dimensions.map(({ label, metres }) => <div key={label}>
          <dt>{label}</dt>
          <dd className="font-semibold tabular-nums">{(metres / METRES_PER_INCH).toFixed(2)} in · {(metres * 1000).toFixed(1)} mm</dd>
        </div>)}
      </dl>
      <p className="text-xs text-muted-foreground">Rounded model dimensions. {item.custom && 'Custom outline. The usable space can be narrower than these overall dimensions.'}</p>
      <h3 className="font-semibold">What to verify</h3>
      <p>{topic.question}</p>
      <ObjectResearch key={item.id} projectId={projectId} kind={kind} objectId={item.id} custom={item.custom}
        fingerprint={item.fingerprint} links={links?.filter(link => link.objectId === item.id) ?? null}
        saving={saving} setSaving={setSaving} onLinks={next => {
          if (!next.some(link => link.objectId === item.id)) filter(false)
          select(item.id)
          show({ ...result, links: next })
        }} />
    </div>}
  </section>
}
