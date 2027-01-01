'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { BookOpen, CircleHelp, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import type { PublishedReferences } from '@/libraries/services/building-standards/library'
import { states, type Saved } from '@/libraries/services/building-standards/plans'
import { MyResearch } from './MyResearch'
import { PlanDiscussion } from './PlanDiscussion'
import { EditionHistory } from './EditionHistory'

type Source = {
  id: number | null
  key: string
  name: string
  topic: string
  area: string
  url: string
  editions: PublishedReferences | null
}

const questions: Record<string, string> = {
  'us-ca-cbsc': 'Which part of Title 24 covers your work? Check the adopting agency, edition and local amendments.',
  'us-or-bcd': 'Which specialty code covers your work? Compare the effective and mandatory dates with your planned permit date.',
  'us-az-leg': 'Which city or county will review the work? Ask for its adopted code, edition and amendments alongside state legislation.',
  'us-hud': 'What kind of housing are you planning? Check the scope of the specific housing program or standard.',
  'us-fema': 'What hazards affect the site? Ask the local floodplain administrator about available maps and requirements.',
  'us-doe': 'What building type and energy systems are involved? Check the program scope and applicable edition.',
  'us-doj': 'Who operates the facility and who will use it? Check the accessibility guidance for that use.',
}

const guides = {
  advisor: 'Explore standards before designing',
  applicability: 'Which standards should I follow?',
  origins: 'Where do standards originate?',
  trust: 'How to check a source',
  sources: 'Find and share a source',
}

function GuideLink({ topic }: { topic: keyof typeof guides }) {
  return <a href={'/learn/guides/building-standards-' + topic} target="_blank" rel="noopener noreferrer"
    className="inline-flex items-center gap-1 rounded-sm text-sm underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
    {guides[topic]}<ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
    <span className="sr-only"> (opens in a new tab)</span>
  </a>
}

function SourceCard({ source, href }: { source: Source, href?: string }) {
  const scope = states.find(state => state.area === source.area)?.name ?? source.topic
  return <article className="flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 text-sm [overflow-wrap:anywhere]">
    <h3 className="text-lg font-semibold">{href
      ? <Link href={href} scroll={false} prefetch={false} className="underline underline-offset-4">{scope}</Link>
      : scope}</h3>
    <p className="flex-1 leading-6">{questions[source.key]}</p>
    <a className="font-medium underline underline-offset-4" href={source.url} target="_blank" rel="noreferrer">
      {source.name} <ExternalLink className="inline size-3.5" />
    </a>
    {source.editions === null ? <p role="status">Catalog unavailable. Try the official source above.</p>
      : !source.editions.length ? <p className="text-muted-foreground">No published Edition to show for this issuer.</p>
      : <details className="border-t pt-3">
        <summary className="cursor-pointer font-medium">Recently verified Editions ({source.editions.length})</summary>
        {source.editions.map(edition => <div key={edition.id} className="mt-3 space-y-1">
          <a href={edition.url} target="_blank" rel="noreferrer" className="underline">{edition.title}</a>
          <p>{edition.label} · Revision {edition.revision}</p>
          <p className="text-xs">Published {edition.publishedOn ?? 'date unknown'} · Verified {edition.verifiedOn}</p>
          <EditionHistory edition={edition} />
        </div>)}
      </details>}
  </article>
}

export default function Advisor({ sources }: { sources: Source[] }) {
  const params = useSearchParams()
  const researchLink = params.get('view') === 'research' && !params.has('source')
  const sessionIds = params.getAll('session')
  const sessionId = sessionIds.length === 1 && /^[1-9]\d{0,9}$/.test(sessionIds[0]) ? Number(sessionIds[0]) : 0
  const [planning, setPlanning] = useState(false)
  const [open, setOpen] = useState(researchLink)
  const [library, setLibrary] = useState(researchLink)
  const [initial, setInitial] = useState<Saved>()
  const blocked = useRef(false)
  function close() {
    if (blocked.current) return
    if (researchLink) window.history.replaceState(null, '', href())
    setOpen(false)
    setLibrary(false)
    setInitial(undefined)
    setPlanning(false)
  }
  const ids = params.getAll('source')
  const selected = ids.length === 1 ? sources.find(source => source.id !== null && String(source.id) === ids[0]) : undefined
  const view = ids.length === 0 ? params.get('view') : null
  const visible = selected ? [selected] : sources.filter(source =>
    view === 'compare' ? states.some(state => state.area === source.area)
      : view === 'federal' && source.area === 'us/federal')
  function href(source?: number, group?: string) {
    const next = new URLSearchParams(params.toString())
    next.delete('source')
    next.delete('view')
    next.delete('session')
    if (source !== undefined) next.set('source', String(source))
    if (group) next.set('view', group)
    return '/dashboard/building-standards' + (next.size ? '?' + next.toString() : '')
  }
  return <main className="mx-auto max-w-6xl space-y-5 px-4 py-8">
    <header className="space-y-3">
      <Badge variant="secondary"><BookOpen className="size-4" /> General guidance</Badge>
      <h1 className="text-3xl font-semibold">Building Standards</h1>
      <p className="max-w-2xl text-muted-foreground">Explore United States sources before you design. You can start without a Project, address or permit date.</p>
    </header>
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="text-xl font-semibold">What would you like to understand?</h2>
      <div className="flex flex-wrap gap-2">
        <Dialog open={open} onOpenChange={value => value ? setOpen(true) : close()}>
          <DialogTrigger asChild><Button variant="success">Ask a Question</Button></DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-y-auto bg-card dark:bg-card">
            {planning ? <PlanDiscussion initial={initial} blocked={blocked} close={close} onExit={() => {
              if (blocked.current) return
              setInitial(undefined)
              setPlanning(false)
            }} sources={sources} /> : library ? <MyResearch sources={sources}
              sessionId={researchLink && sessionIds.length ? sessionId : undefined} resume={item => {
              setInitial(item)
              setPlanning(true)
            }} /> : <>
            <DialogHeader>
              <DialogTitle>Where should I start?</DialogTitle>
              <DialogDescription>General guidance · Choose a question to explore.</DialogDescription>
            </DialogHeader>
            <Button variant="success" onClick={() => setPlanning(true)}>Discuss My Plans</Button>
            {([
              ['Which edition should I look for?', 'Start with the type of work, intended use and anticipated permit date. Ask the reviewing office which edition and transition dates apply.', 'applicability'],
              ['Can I compare states without a city?', 'Yes. Choose Compare States to see where to start in each state. Leave local amendments unresolved until you know the city or county.', 'advisor'],
              ['How do federal and state sources fit together?', 'Explore federal topics separately. Check each source’s scope against your planned use, then check state and local sources for the same work.', 'origins'],
            ] as const).map(([question, answer, topic]) => <details key={question} className="rounded-lg border bg-muted/40 p-3 text-sm">
              <summary className="cursor-pointer font-medium">{question}</summary>
              <p className="my-2 leading-6">{answer}</p>
              <GuideLink topic={topic} />
            </details>)}
            </>}
          </DialogContent>
        </Dialog>
        <Button variant="outline" onClick={() => {
          setLibrary(true)
          setOpen(true)
        }}>My Research</Button>
        <Button variant="outline" asChild>
          <Link href={href(undefined, 'compare')} scroll={false} prefetch={false} aria-current={view === 'compare' ? 'page' : undefined}>Compare States</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href={href(undefined, 'federal')} scroll={false} prefetch={false} aria-current={view === 'federal' ? 'page' : undefined}>Federal Topics</Link>
        </Button>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t pt-3">
        <span className="text-sm text-muted-foreground">Browse sources</span>
        {states.map(state => {
          const source = sources.find(item => item.area === state.area)
          if (!source?.id) return <Button key={state.area} size="sm" variant="outline" disabled>{state.name}</Button>
          const active = selected === source
          return <Button key={state.area} size="sm" variant={active ? 'success' : 'outline'} asChild>
            <Link href={href(source.id)} scroll={false} prefetch={false} aria-current={active ? 'page' : undefined}>{state.name}</Link>
          </Button>
        })}
      </div>
    </section>
    {ids.length > 0 && !selected && <p role="status">Source unavailable. Compare states or browse federal topics.</p>}
    <nav aria-label="Building Standards guides" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
      <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
        {ids.length ? <><CircleHelp className="size-4" />Source Help</> : <><BookOpen className="size-4" />Learn</>}
      </span>
      {selected && <GuideLink topic="trust" />}
      <GuideLink topic={ids.length ? 'sources' : view === 'compare' ? 'applicability' : view === 'federal' ? 'origins' : 'advisor'} />
    </nav>
    {visible.length > 0 && <section className="space-y-3">
      <h2 aria-live="polite" className="text-xl font-semibold">{view === 'compare' ? 'Compare states'
        : view === 'federal' ? 'Federal topics' : selected?.name}</h2>
      <p className="text-sm text-muted-foreground">These sources are starting points. Confirm scope, effective dates and local requirements before relying on an Edition.</p>
      <div className={selected ? 'max-w-2xl' : 'grid gap-3 md:grid-cols-2 lg:grid-cols-3'}>
        {visible.map(source => <SourceCard key={source.key} source={source} href={selected || !source.id ? undefined : href(source.id)} />)}
      </div>
    </section>}
  </main>
}
