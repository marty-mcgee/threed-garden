import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { planFor, reviewKey, type Library, type Reference, type Saved } from '@/libraries/services/building-standards/plans'
import { loadResearch } from './actions'

export function useLibrary() {
  const [data, setData] = useState<Library | null>()
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let active = true
    loadResearch().catch(() => null).then(value => {
      if (active) setData(value)
    })
    return () => { active = false }
  }, [attempt])
  return {
    data,
    loading: data === undefined ? <p role="status">Loading research…</p> : !data ?
      <Button variant="outline" onClick={() => {
        setData(undefined)
        retry(value => value + 1)
      }}>Research unavailable · Retry</Button> : null,
  }
}

export const control = 'block w-full min-w-0 rounded-md border bg-background p-2 text-sm'

export function MyResearch({ sources, resume, sessionId }: {
  sources: Reference[]
  resume: (item: Saved) => void
  sessionId?: number
}) {
  const { data, loading } = useLibrary()
  const [query, search] = useState('')
  const [project, select] = useState('')
  const [openOnly, filter] = useState(false)
  const [selected, selectSession] = useState(sessionId)
  const items = data?.sessions.filter(item =>
    (selected === undefined || item.id === selected) &&
    (!project || item.projects.includes(Number(project))) &&
    [item.title, ...item.tags].some(text => text.toLowerCase().includes(query.trim().toLowerCase())))
    .map(item => ({
      item,
      open: planFor(item.answers, sources).tasks.filter(task => !item.reviewed.includes(reviewKey(task))).length,
    })).filter(row => !openOnly || row.open)
  return <>
    <DialogHeader>
      <DialogTitle>My Research</DialogTitle>
      <DialogDescription>Your private Advisor sessions, most recent first.</DialogDescription>
    </DialogHeader>
    {loading}
    {data && <>
      {selected !== undefined ? <Button variant="outline" onClick={() => selectSession(undefined)}>Show All Sessions</Button> : <>
      <input className={control} aria-label="Search titles and tags" placeholder="Search titles and tags" value={query} onChange={e => search(e.target.value)} />
      <select className={control} aria-label="Filter by Project" value={project} onChange={e => select(e.target.value)}>
        <option value="">All Projects and unlinked sessions</option>
        {data.projects.map(p => <option key={p.id} value={p.id}>{p.name} · #{p.id}</option>)}
      </select>
      <label className="text-sm"><input type="checkbox" checked={openOnly} onChange={e => filter(e.target.checked)} /> Open questions only</label>
      </>}
      {!items?.length && <p className="text-sm">{selected !== undefined ? 'This session is unavailable.' : data.sessions.length ? 'No matching sessions.' : 'Choose Discuss My Plans, then Save Progress to keep a session here.'}</p>}
      {items?.map(({ item, open }) => <article key={item.id} className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm [overflow-wrap:anywhere]">
        <h3 className="font-semibold">{item.title}</h3>
        <p>{open} open · {new Date(item.updated).toLocaleString()}</p>
        {!!item.tags.length && <p>{item.tags.join(' · ')}</p>}
        <p className="text-muted-foreground">{data.projects.filter(p => item.projects.includes(p.id)).map(p => p.name).join(', ') || 'No linked Projects'}</p>
        <Button variant="success" onClick={() => resume(item)}>Resume</Button>
      </article>)}
    </>}
  </>
}
