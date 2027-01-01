import Link from 'next/link'
import { BookOpen, ExternalLink } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DesignInspection } from './DesignInspection'
import { planFor, reviewKey, type Reference, type Saved } from '@/libraries/services/building-standards/plans'

type Props = {
  project: { id: number, name: string }
  sessions: Saved[]
  sources: Reference[]
}

const advisor = '/dashboard/building-standards'

export function ProjectResearch({ project, sessions, sources }: Props) {
  return <main className="mx-auto max-w-4xl space-y-5 px-4 py-8 [overflow-wrap:anywhere]">
    <Link href="/dashboard" className="text-sm underline underline-offset-4">Back to My Projects</Link>
    <header className="space-y-2">
      <p className="text-sm text-muted-foreground">{project.name} · Project #{project.id}</p>
      <h1 className="flex items-center gap-2 text-2xl font-semibold">
        <BookOpen aria-hidden className="size-6 text-emerald-700 dark:text-emerald-300" /> My Research
      </h1>
      <p className="text-sm">Your private Building Standards sessions linked to this Project. Only you can see them.</p>
    </header>
    <DesignInspection key={project.id} projectId={project.id} />
    {!sessions.length && <p className="rounded-lg border bg-muted/40 p-4">No research linked yet.</p>}
    {sessions.map(item => {
      const { tasks } = planFor(item.answers, sources)
      const open = tasks.filter(task => !item.reviewed.includes(reviewKey(task)))
      const saved = item.references
      const authorities = sources.filter(source => source.id && saved.some(ref => ref.authorityId === source.id))
      const editions = authorities.flatMap(source => source.editions ?? [])
        .filter(edition => saved.some(ref => ref.editionId === edition.id) && saved.some(ref => ref.standardId === edition.standardId))
      const changes = tasks.filter(task => task.relationshipId && saved.some(ref => ref.relationshipId === task.relationshipId))
      const missing = saved.some(ref =>
        (ref.authorityId && !authorities.some(source => source.id === ref.authorityId)) ||
        (ref.editionId && !editions.some(edition => edition.id === ref.editionId)) ||
        (ref.standardId && !editions.some(edition => edition.standardId === ref.standardId)) ||
        (ref.relationshipId && !changes.some(change => change.relationshipId === ref.relationshipId)))
      return <article key={item.id} className="space-y-3 rounded-xl border bg-card p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{item.title}</h2>
          <Button variant="success" size="sm" asChild>
            <Link prefetch={false} href={advisor + '?view=research&session=' + item.id}>Open in Advisor</Link>
          </Button>
        </div>
        <p className="text-muted-foreground">Saved {item.updated.slice(0, 10)} · {item.answers.state || 'State undecided'}
          {item.tags.length ? ' · ' + item.tags.join(' · ') : ''}</p>
        <details className="rounded-lg border bg-muted/30 px-3">
          <summary className="cursor-pointer py-3 font-medium">Open questions ({open.length})</summary>
          <p className="pb-2 text-xs text-muted-foreground">Includes current questions from the Advisor. Check local requirements with the reviewing office.</p>
          {open.map(task => <div key={task.key} className="space-y-1 border-t py-3">
            <h3 className="font-medium">{task.title}</h3>
            <p>{task.question}</p>
            <p className="text-xs text-muted-foreground">{task.hint}</p>
          </div>)}
        </details>
        <section className="space-y-2">
          <h3 className="font-semibold">Saved references</h3>
          {authorities.map(source => <Link key={source.key} className="block underline underline-offset-4"
            prefetch={false} href={advisor + '?source=' + source.id}>{source.name}</Link>)}
          {editions.map(edition => <a key={edition.id} className="block underline underline-offset-4"
            href={edition.url} target="_blank" rel="noreferrer">{edition.title} · {edition.label} <ExternalLink className="inline size-3" aria-hidden /></a>)}
          {changes.map(task => <a key={task.key} className="block underline underline-offset-4"
            href={task.links[0].url} target="_blank" rel="noreferrer">{task.changeLabel} · {task.links[0].label}</a>)}
          {!saved.length && <p>No references saved.</p>}
          {missing && <p role="status">Some saved references are outside the current published results or unavailable. Check the official source.</p>}
        </section>
      </article>
    })}
    <section className="space-y-3 rounded-xl border bg-muted/30 p-4 text-sm">
      <h2 className="font-semibold">Link another session</h2>
      <p>In My Research, resume a session and choose <strong>Edit Session</strong>. Select {project.name} (#{project.id}) and apply the changes. To start new research, use Save Progress in Discuss My Plans.</p>
      <Button asChild variant={sessions.length ? 'outline' : 'success'}>
        <Link prefetch={false} href={advisor + '?view=research'}>Browse My Research</Link>
      </Button>
    </section>
  </main>
}
