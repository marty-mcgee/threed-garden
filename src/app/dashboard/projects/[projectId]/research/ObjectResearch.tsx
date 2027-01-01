import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { planFor, reviewKey } from '@/libraries/services/building-standards/plans'
import type { InspectionKind } from '@/libraries/services/threed/design/inspect-saved-design'
import { loadSceneResearch } from '../../../building-standards/actions'
import { updateObjectLink } from './inspect'

type Links = NonNullable<Awaited<ReturnType<typeof updateObjectLink>>>

const questions = {
  door: [
    'Which spaces does this doorway connect, and who uses the route?',
    'What clear width remains with the door open and hardware installed?',
    'How much space is available on each side for approach and operation?',
  ],
  window: [
    'What is the room used for, and what function must this window serve?',
    'How high is the sill above the finished floor? Compare the floor and wall base elevations.',
    'How wide and tall is the unobstructed opening when the window is fully open?',
  ],
  stairs: [
    'Which levels and uses does this flight serve?',
    'What is the narrowest clear width between handrails or other obstructions?',
    'Where is headroom lowest, and how much space is available at each landing?',
  ],
}

type Props = {
  projectId: number
  kind: InspectionKind
  objectId: string
  custom: boolean
  fingerprint: string
  links: Links | null
  saving: boolean
  setSaving: (value: boolean) => void
  onLinks: (links: Links) => void
}

export function ObjectResearch({ projectId, kind, objectId, custom, fingerprint, links, saving, setSaving, onLinks }: Props) {
  const [research, setResearch] = useState<Awaited<ReturnType<typeof loadSceneResearch>>>()
  const [busy, setBusy] = useState(false)
  const [selection, select] = useState('')
  const [message, report] = useState('')
  const [prompt, choose] = useState('')
  const session = research?.sessions.find(item => String(item.id) === selection)
  const tasks = research && session ? planFor(session.answers, research.sources).tasks : []
  const open = tasks.filter(task => !session?.reviewed.includes(reviewKey(task)))
  const attached = links?.filter(link => link.sessionId === session?.id) ?? []
  const available = tasks.filter(task => !attached.some(link => link.promptKey === task.key) &&
    !task.key.startsWith('directory:') && session?.savedQuestions.includes(reviewKey(task)))

  async function change(promptKey: string, removeId?: number) {
    if (!session || saving || !promptKey) return
    setSaving(true)
    report('')
    try {
      const next = await updateObjectLink({
        sessionId: session.id,
        revision: session.revision,
        projectId,
        kind,
        objectId,
        fingerprint,
        promptKey,
        removeId,
      })
      if (!next) {
        report('The saved object, question or session may have changed. Inspect the Design again.')
        return
      }
      onLinks(next)
      choose('')
      report(removeId ? 'Link removed.' : 'Question linked.')
    } catch {
      report('Could not confirm the change. Inspect again before retrying.')
    } finally {
      setSaving(false)
    }
  }

  async function load() {
    setBusy(true)
    setResearch(await loadSceneResearch(projectId).catch(() => null))
    setBusy(false)
  }

  if (!research) return <div className="space-y-2">
    {!!links?.length && <p>{links.length} linked {links.length === 1 ? 'question' : 'questions'}
      {links.some(link => link.fingerprint !== fingerprint) && ' · Object changed since linking. Review again.'}</p>}
    {research === null && <p role="alert">Could not load linked research. Check your Project access.</p>}
    <Button variant="success" disabled={busy} onClick={load}>
      {busy ? 'Loading…' : research === null ? 'Retry' : 'Review With My Research'}
    </Button>
  </div>

  return <section className="space-y-3 border-t pt-3 [overflow-wrap:anywhere]">
    <h4 className="font-semibold">Questions about {objectId}</h4>
    <ul className="list-disc space-y-2 pl-5">
      {questions[kind].map(question => <li key={question}>{question}</li>)}
      {custom && <li>Where does the custom outline reduce usable space?</li>}
    </ul>
    {research.sessions.length ? <label className="block font-medium">Compare with a linked session
      <select className="mt-1 block w-full min-w-0 rounded-md border bg-background p-2 font-normal"
        value={selection} disabled={saving} onChange={event => {
          select(event.target.value)
          choose('')
          report('')
        }}>
        <option value="">Select a session</option>
        {research.sessions.map(item => <option key={item.id} value={item.id}>{item.title} · #{item.id}
          {links?.some(link => link.sessionId === item.id) ? ' · Linked' : ''}</option>)}
      </select>
    </label> : <p>No linked sessions yet. In My Research, start a discussion and use Save Progress to link this Project.</p>}
    {session && <>
      <p>Does this object fit the scope of <strong>{session.title}</strong>? Confirm the planned use and location before relying on its references.</p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        {[
          ['Building', session.answers.building],
          ['Use', session.answers.use],
          ['Work', session.answers.work],
          ['State', session.answers.state],
          ['Permit month', session.answers.timing],
        ].map(([label, answer]) => <div key={label} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd>{answer || 'Undecided'}</dd>
        </div>)}
      </dl>
      {links === null ? <p>Saved object links are unavailable. You can still compare this session.</p> : <div className="space-y-2 rounded-lg border bg-card p-3">
        <h5 className="font-medium">Linked questions ({attached.length})</h5>
        {tasks.some(task => !session.savedQuestions.includes(reviewKey(task))) &&
          <p>New or changed questions must be saved in My Research before linking.</p>}
        {attached.map(link => {
          const task = tasks.find(item => item.key === link.promptKey)
          const changed = link.fingerprint !== fingerprint || link.promptVersion !== 1 ||
            (task?.revision ?? null) !== link.evidenceRevision
          return <div key={link.id} className="space-y-1 border-t pt-2">
            <p>{task?.question ?? 'Question unavailable in the current catalog.'}</p>
            {changed && <p className="text-amber-800 dark:text-amber-200">Object or evidence changed. Recheck before relinking.</p>}
            <Button size="sm" variant="outline" disabled={saving} onClick={() => change(link.promptKey, link.id)}>Unlink Question</Button>
          </div>
        })}
        {!!available.length && <>
          <select aria-label="Question to link" className="w-full min-w-0 rounded-md border bg-background p-2"
            disabled={saving} value={prompt} onChange={event => {
              choose(event.target.value)
              report('')
            }}>
            <option value="">Select a saved research question</option>
            {available.map(task => <option key={task.key} value={task.key}>{task.title} · {task.question}</option>)}
          </select>
          {prompt && <p>{available.find(task => task.key === prompt)?.question}</p>}
          <Button variant="success" disabled={!prompt || saving} onClick={() => change(prompt)}>Link Question</Button>
        </>}
        <p role="status">{saving ? 'Saving…' : message}</p>
      </div>}
      <details className="rounded-lg border bg-card px-3">
        <summary className="cursor-pointer py-3 font-medium">Open session questions ({open.length})</summary>
        {open.map(task => <div key={task.key} className="space-y-2 border-t py-3">
          <h5 className="font-medium">{task.title}</h5>
          <p>{task.question}</p>
          {task.links.map((link, index) => <a key={index} className="block underline underline-offset-4"
            href={link.url} target="_blank" rel="noreferrer">
            {link.label} <ExternalLink className="inline size-3" aria-hidden />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>)}
        </div>)}
        {!open.length && <p className="pb-3">All current session questions are marked reviewed. The object still needs its own review.</p>}
      </details>
    </>}
    <p className="text-xs text-muted-foreground">Only explicit question links are saved. Your answers, review marks and Design stay unchanged.</p>
    <Button variant="outline" disabled={saving} onClick={() => {
      select('')
      choose('')
      report('')
      setResearch(undefined)
    }}>Close Comparison</Button>
  </section>
}
