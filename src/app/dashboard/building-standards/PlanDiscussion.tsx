'use client'

import { useEffect, useRef, useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogClose, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { planFor, reviewKey, states, steps, type Answers, type Reference, type Saved } from '@/libraries/services/building-standards/plans'
import { planningSources } from '@/libraries/services/building-standards/planning-sources'
import { EditionHistory } from './EditionHistory'
import { SessionControls } from './SessionControls'

type Props = {
  sources: Reference[]
  onExit: () => void
  close: () => void
  blocked: React.RefObject<boolean>
  initial?: Saved
  projectId?: number
}

export function PlanDiscussion({ sources, onExit, initial, blocked, close, projectId }: Props) {
  const [saved, setSaved] = useState(!!initial)
  const [answers, setAnswers] = useState<Answers>(initial?.answers ?? {})
  const { state, offices, topics, tasks } = planFor(answers, sources)
  const [position, setPosition] = useState(() => {
    const prompt = steps.findIndex(item => 'planning:' + item.key === initial?.resume)
    return !initial ? 0 : prompt < 0 ? steps.length : prompt
  })
  const [research, setResearch] = useState<number | null>(() => {
    const index = tasks.findIndex(task => task.key === initial?.resume)
    return initial?.resume === 'questions' ? tasks.length : index < 0 ? null : index
  })
  const [marks, setReviewed] = useState<string[]>(initial?.reviewed ?? [])
  const reviewed = tasks.flatMap((task, index) => marks.includes(reviewKey(task)) ? [index] : [])
  const changed = marks.length !== reviewed.length
  const heading = useRef<HTMLHeadingElement>(null)
  const step = steps.at(position)
  const result = !step
  // The summary has no question. React Compiler can read handler dependencies during render.
  const answerKey = step?.key
  useEffect(() => {
    heading.current?.focus()
  }, [position, research])

  function answer(value: string) {
    if (!answerKey) return
    if (value !== (answers[answerKey] ?? '')) setReviewed([])
    setAnswers(previous => ({ ...previous, [answerKey]: value }))
  }

  const controls = <div key="session" className="space-y-2">
    {changed && <p role="status" className="text-sm">Some previously reviewed items changed or are unavailable. Check the current questions before relying on this session.</p>}
    <SessionControls initial={initial} projectId={projectId} onSaved={setSaved} blocked={blocked} close={close}
      answers={answers} reviewed={reviewed.map(index => reviewKey(tasks[index]))}
      resume={research !== null ? tasks[research]?.key ?? 'questions' : result ? 'summary' : 'planning:' + step.key} />
  </div>
  if (research !== null) {
    const task = tasks[research]
    const open = tasks.length - reviewed.length
    return <>
      <DialogHeader className="pr-6 text-left">
        <DialogTitle ref={heading} tabIndex={-1} className="outline-none">
          {task ? 'Guided Regulatory Research' : 'Questions for the reviewing office'}
        </DialogTitle>
        <DialogDescription>{task ? `Step ${research + 1} of ${tasks.length} · ` : ''}{open} open · {reviewed.length} reviewed by you</DialogDescription>
      </DialogHeader>
      {task ? <section className="space-y-3 text-sm [overflow-wrap:anywhere]">
        <h3 className="font-semibold">{task.title}</h3>
        <p>{task.question}</p>
        <p className="text-muted-foreground">{task.hint}</p>
        {task.links.map((link, index) => <a key={index} href={link.url} target="_blank" rel="noreferrer"
          className="flex items-center gap-2 underline underline-offset-4">
          {link.label}<ExternalLink aria-hidden className="size-4 shrink-0" />
          <span className="sr-only"> (opens in a new tab)</span>
        </a>)}
        <label className="flex cursor-pointer items-center gap-2 rounded-lg border bg-muted/40 p-3">
          <input type="checkbox" className="size-4 accent-emerald-700" checked={reviewed.includes(research)}
            onChange={event => setReviewed(event.target.checked
              ? [...marks, reviewKey(task)] : marks.filter(key => key !== reviewKey(task)))} />
          I reviewed this question. Leave unchecked to keep it open.
        </label>
      </section> : <section className="space-y-2 text-sm">
        {open === 0 && <p>You reviewed every question. Confirm any conclusions with the reviewing office.</p>}
        <p>Select a question to revisit it.</p>
        {tasks.map((item, index) => ({ item, index }))
          .sort((a, b) => Number(reviewed.includes(a.index)) - Number(reviewed.includes(b.index)))
          .map(({ item, index }) => <button key={index} type="button" onClick={() => setResearch(index)}
          className="block w-full rounded-lg border p-3 text-left hover:bg-muted">
          <span className="block text-xs font-medium text-muted-foreground">{reviewed.includes(index) ? 'Reviewed' : 'Open'} · {item.title}</span>
          {item.question}
        </button>)}
      </section>}
      <p className="text-xs text-muted-foreground">Changing an answer resets the checklist. Personal review does not establish compliance.</p>
      {controls}
      <div className="flex flex-wrap gap-2 border-t pt-3">
        <Button variant="outline" onClick={() => setResearch(research ? research - 1 : null)}>Back</Button>
        {research > 0 && <Button variant="ghost" onClick={() => setResearch(null)}>Summary</Button>}
        {research < tasks.length - 1 && <Button variant="ghost" onClick={() => setResearch(tasks.length)}>All Questions</Button>}
        {task ? <Button className="ml-auto" variant="success" onClick={() => setResearch(research + 1)}>
          {research === tasks.length - 1 ? 'See Questions' : 'Next'}
        </Button> : <DialogClose asChild><Button className="ml-auto" variant="success">Done</Button></DialogClose>}
      </div>
    </>
  }

  function reference(source: Reference) {
    const readings = planningSources(source.key, answers)
    return <div className="space-y-1 text-sm [overflow-wrap:anywhere]">
      <a className="inline-flex items-center gap-1 underline underline-offset-4"
        href={source.id ? '/dashboard/building-standards?source=' + source.id : source.url}
        target="_blank" rel="noopener noreferrer">
        {source.name}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
        <span className="sr-only"> (opens in a new tab)</span>
      </a>
      {source.editions?.length ? <details className="text-xs">
        <summary className="cursor-pointer">Published references to check ({source.editions.length})</summary>
        {source.editions.map(edition => <div key={edition.id} className="mt-2 space-y-1">
          <a className="underline" href={edition.url} target="_blank" rel="noopener noreferrer">{edition.title} · {edition.label}</a>
          <span className="block text-muted-foreground">Revision {edition.revision} · Verified {edition.verifiedOn}</span>
          <EditionHistory edition={edition} month={answers.timing} />
        </div>)}
      </details> : <p className="text-xs text-muted-foreground">{source.editions === null
        ? 'Catalog unavailable.' : 'No published Edition listed in ThreeD.'}</p>}
      {!!readings.length && <div className="space-y-2 rounded-lg border bg-muted/40 p-3 text-xs leading-relaxed">
        <p className="font-medium text-muted-foreground">Official reading · Checked January 1, 2027</p>
        {readings.map(item => <div key={item.url}>
          <a className="inline-flex items-center gap-1 font-medium underline underline-offset-4"
            href={item.url} target="_blank" rel="noopener noreferrer">
            {item.title}<ExternalLink aria-hidden="true" className="size-3 shrink-0" />
            <span className="sr-only"> (opens in a new tab)</span>
          </a>
          <p>{item.note}</p>
        </div>)}
      </div>}
    </div>
  }

  return <>
    <DialogHeader className="pr-6 text-left">
      <DialogTitle ref={heading} tabIndex={-1} className="leading-snug outline-none">
        {result ? 'Questions for your reviewing office' : step.title}
      </DialogTitle>
      <DialogDescription>General guidance · {result ? 'Planning summary' : `Question ${position + 1} of ${steps.length}`}</DialogDescription>
    </DialogHeader>
    {result ? <div className="space-y-4 text-sm">
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border bg-muted/40 p-3">
        {steps.map(({ key }) => <div key={key} className="contents">
          <dt className="capitalize text-muted-foreground">{key}</dt>
          <dd>{answers[key] || 'Undecided'}</dd>
        </div>)}
      </dl>
      <Button variant="success" className="w-full" onClick={() => setResearch(0)}>Guide My Research</Button>
      <section className="space-y-2">
        <h3 className="font-semibold">What to confirm</h3>
        <ul className="list-disc space-y-2 pl-5">
          <li>{answers.building && answers.use
            ? `How would you classify this proposal (${answers.building.toLowerCase()}) for the intended use (${answers.use.toLowerCase()})?`
            : 'What information about the building and its users do you need to classify the proposal?'}</li>
          <li>{state ? `Which city or county office in ${state.name} reviews this site, and what local amendments should I check?`
            : 'Which state, city or county will review the site? Compare the sources below while the location is open.'}</li>
          <li>{answers.work === 'Deck or outdoor structure' ? 'What drawings and measurements should I bring for the deck, supports, stairs and guards?'
            : answers.work === 'Change of use' ? 'How should I document the existing and proposed uses?'
              : `Which parts of the building should I document for ${answers.work?.toLowerCase() || 'the proposed work'}?`}</li>
          <li>{answers.timing ? `Which edition and transition dates should I check for a permit application in ${answers.timing}?`
            : 'Which date determines the edition, and when is the next transition?'}</li>
        </ul>
      </section>
      <section className="space-y-2 border-t pt-3">
        <h3 className="font-semibold">{state?.name ?? 'Compare states'}</h3>
        {offices.map(source => <div key={source.key}>{reference(source)}</div>)}
      </section>
      {!!topics.length && <section className="space-y-3 border-t pt-3">
        <h3 className="font-semibold">Federal topics to investigate</h3>
        {topics.map(topic => {
          const source = sources.find(item => item.key === topic.key)
          return <div key={topic.key} className="space-y-1">
            <p>{topic.question}</p>
            {source && reference(source)}
          </div>
        })}
      </section>}
      <p className="text-xs text-muted-foreground">These prompts do not establish which rules apply. Check official sources and local requirements.</p>
    </div> : <div className="space-y-3" key={step.key}>
      <p className="text-sm">{step.hint}</p>
      {step.key === 'timing' ? <input type="month" aria-label="Permit month" className="w-full rounded-md border bg-background p-2"
        value={answers.timing ?? ''} onChange={event => answer(event.target.value)} />
        : <fieldset className="grid gap-2" aria-label={step.title}>
          {(step.key === 'state' ? states.map(item => item.name) : step.choices).map(choice =>
            <label key={choice} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm has-checked:border-emerald-600 has-checked:bg-emerald-500/10">
              <input type="radio" name={step.key} className="accent-emerald-700" checked={answers[step.key] === choice} onChange={() => answer(choice)} />
              {choice}
            </label>)}
        </fieldset>}
      <p className="text-xs text-muted-foreground">{saved ? 'Changes autosave. Changing an answer resets the checklist. Questions removed from the plan lose their object links.' : 'Optional. Use Save Progress to keep answers after closing.'}</p>
    </div>}
    {controls}
    <div className="flex flex-wrap items-center gap-2 border-t pt-3">
      <Button variant="outline" onClick={() => position ? setPosition(position - 1) : onExit()}>Back</Button>
      {result ? <>
        {!saved && <Button variant="ghost" className="ml-auto" onClick={() => {
          setAnswers({})
          setReviewed([])
          setPosition(0)
        }}>Start Over</Button>}
        <DialogClose asChild><Button variant="outline">Done</Button></DialogClose>
      </> : <>
        <Button variant="ghost" className="ml-auto" onClick={() => {
          answer('')
          setPosition(position + 1)
        }}>Skip</Button>
        <Button variant="success" disabled={!answers[step.key]} onClick={() => setPosition(position + 1)}>
          {position === steps.length - 1 ? 'See Summary' : 'Next'}
        </Button>
      </>}
    </div>
  </>
}
