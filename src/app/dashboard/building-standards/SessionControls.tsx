import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import type { Draft, Saved } from '@/libraries/services/building-standards/plans'
import { control, useLibrary } from './MyResearch'
import { saveProgress } from './actions'

type Details = Pick<Draft, 'title' | 'projects' | 'tags'>
type Props = Omit<Draft, keyof Details> & {
  initial?: Saved
  projectId?: number
  blocked: RefObject<boolean>
  onSaved: (saved: boolean) => void
  close: () => void
}

function DetailsForm({ details, apply, cancel, creating }: {
  details: Details
  apply: (value: Details) => void
  cancel: () => void
  creating: boolean
}) {
  const { data, loading } = useLibrary()
  const [title, setTitle] = useState(details.title)
  const [labels, setLabels] = useState(details.tags.join(', '))
  const [projects, setProjects] = useState(details.projects)
  const tags = labels.split(',').map(tag => tag.trim()).filter(Boolean)
  const valid = tags.length <= 30 && tags.every(tag => tag.length <= 50) && new Set(tags.map(tag => tag.toLowerCase())).size === tags.length
  return <form className="space-y-3 rounded-lg border bg-muted/30 p-3 text-sm" onSubmit={event => {
    event.preventDefault()
    if (valid && title.trim()) apply({
      title: title.trim(),
      tags,
      projects,
    })
  }}>
    <label className="block">Session title<input className={control} value={title} required maxLength={120} onChange={e => setTitle(e.target.value)} /></label>
    <label className="block">Tags, separated by commas<input className={control} value={labels} onChange={e => setLabels(e.target.value)} /></label>
    {!valid && <p role="alert">Use up to 30 unique tags of 50 characters each.</p>}
    <fieldset className="max-h-40 space-y-1 overflow-auto">
      <legend>Link Projects (optional)</legend>
      {loading}
      {data && !data.projects.length && <p>No active Projects available.</p>}
      {data?.projects.map(p => <label className="block py-1" key={p.id}>
        <input type="checkbox" checked={projects.includes(p.id)} onChange={e =>
          setProjects(e.target.checked ? [...projects, p.id] : projects.filter(id => id !== p.id))} /> {p.name} · #{p.id}
      </label>)}
      {data && projects.filter(id => !data.projects.some(p => p.id === id)).map(id =>
        <Button key={id} type="button" variant="outline" onClick={() => setProjects(projects.filter(p => p !== id))}>Remove unavailable Project #{id}</Button>)}
    </fieldset>
    <p className="text-xs text-muted-foreground">Only you can see this research. Changes autosave to the same session across all linked Projects.</p>
    {details.projects.some(id => !projects.includes(id)) && <p role="status" className="text-amber-800 dark:text-amber-200">
      Removing a Project also removes this session’s question links to its Design objects.
    </p>}
    <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" onClick={cancel}>Cancel</Button>
      <Button variant="success" type="submit" disabled={!valid || !title.trim()}>{creating ? 'Save Session' : 'Apply Changes'}</Button>
    </div>
  </form>
}

export function SessionControls({ initial, blocked, onSaved, answers, reviewed, resume, close, projectId }: Props) {
  const [details, setDetails] = useState<Details>({
    title: initial?.title ?? '',
    projects: initial?.projects ?? (projectId ? [projectId] : []),
    tags: initial?.tags ?? [],
  })
  const [editing, edit] = useState(false)
  const [enabled, enable] = useState(!!initial)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const identity = useRef(initial ? {
    id: initial.id,
    revision: initial.revision,
  } : null)
  const snapshot = JSON.stringify({
    ...details,
    answers,
    reviewed,
    resume,
  })
  const [accepted, accept] = useState(initial ? snapshot : '')
  const dirty = enabled && snapshot !== accepted
  useLayoutEffect(() => {
    blocked.current = busy || dirty || editing
    return () => { blocked.current = false }
  }, [busy, dirty, editing, blocked])
  useEffect(() => {
    if (!dirty && !busy) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy])
  useEffect(() => {
    if (!dirty || busy || error) return
    const timer = setTimeout(async () => {
      setBusy(true)
      try {
        const result = await saveProgress(JSON.parse(snapshot), identity.current)
        if ('error' in result) {
          setError(result.error)
        } else {
          identity.current = result
          accept(snapshot)
          onSaved(true)
        }
      } catch {
        setError('Save not confirmed. Check My Research before retrying a new session.')
      } finally {
        setBusy(false)
      }
    }, identity.current ? 400 : 0)
    return () => clearTimeout(timer)
  }, [dirty, busy, error, snapshot, onSaved])
  if (editing) return <DetailsForm details={details} creating={!identity.current} cancel={() => edit(false)}
    apply={value => {
      setDetails(value)
      enable(true)
      edit(false)
      setError('')
    }} />
  return <div className="flex flex-wrap items-center gap-2 border-t pt-2 text-xs">
    {enabled && <span role="status" className="min-w-0 flex-1 [overflow-wrap:anywhere]">
      {details.title} · {error ? 'Unsaved' : busy ? 'Saving…' : dirty ? 'Pending…' : 'Saved'}
    </span>}
    <Button size="sm" variant="outline" disabled={busy} onClick={() => edit(true)}>{enabled ? 'Edit Session' : 'Save Progress'}</Button>
    {error && <>
      <p role="alert" className="w-full text-destructive">{error}</p>
      <Button size="sm" variant="success" onClick={() => setError('')}>Retry</Button>
      {identity.current && <Button size="sm" variant="outline" onClick={() => {
        identity.current = null
        setError('')
      }}>Save as Copy</Button>}
      <Button size="sm" variant="ghost" onClick={() => {
        if (window.confirm('Discard unsaved changes and close this session?')) {
          blocked.current = false
          close()
        }
      }}>Discard Changes</Button>
    </>}
  </div>
}
