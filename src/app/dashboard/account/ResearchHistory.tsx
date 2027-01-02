import { db } from '@/libraries/db/client'
import { accountResearchStatus } from '@/libraries/services/building-standards/instance-access'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import { myResearch } from '@/libraries/services/building-standards/sessions'
import { steps } from '@/libraries/services/building-standards/plans'
import { AccountHelp } from './AccountHelp'

export async function ResearchHistory({ actor }: { actor: string }) {
  const status = await accountResearchStatus(actor)
  if (!status) return null
  const { scope, enforced, state, paid, current, scheduled, end } = status
  const library = scope ? await myResearch(db, actor, undefined, scope.createdBefore).catch(() => null) : null
  const full = state === 'active' && paid === 'full'
  const readable = paid === 'read' || paid === 'full' || Boolean(library?.sessions.length)
  return (
    <section id="research-history" aria-labelledby="optional-modules" className="space-y-3">
      <h2 id="optional-modules" className="font-semibold">Optional Modules</h2>
      <article aria-labelledby="research-title" className="space-y-3 rounded-xl border border-t-4 border-t-emerald-600/60 bg-card bg-gradient-to-b from-emerald-500/10 to-card p-4 text-sm">
        <div className="flex items-center gap-1">
          <h3 id="research-title" className="text-lg font-semibold">Building Standards</h3>
          <AccountHelp label="Building Standards">
            Full access requires paid coverage for both the Base Plan and Building Standards. Saved research is retained when coverage ends.
            {!enforced && ' Research restrictions are off during this preview.'}
          </AccountHelp>
        </div>
        <p className="font-medium">{state === 'unknown' ? 'Module availability unknown'
          : full ? 'Full access · Verified payment'
          : readable ? 'Read-only history'
          : current === 'verified' ? 'No verified paid access' : 'Access verification unavailable'}</p>
        {state === 'disabled' && <p>This installation has disabled the Module. Saved records are retained.</p>}
        {end && <p>{scheduled ? 'Cancellation scheduled. Paid coverage ends ' : 'Current paid period ends '}
          <time dateTime={end}>{end.slice(0, 19).replace('T', ' ')} UTC</time>.</p>}
        {current !== 'verified' && <p>Current payment could not be verified. Your saved research is retained.</p>}
        {!enforced && <p className="text-muted-foreground">Test billing preview · Restrictions off</p>}
        {full && <Button asChild variant="success">
          <Link href="/dashboard/building-standards">Open Advisor</Link>
        </Button>}
        {state === 'active' && current === 'verified' && (!full || scheduled) &&
          <Link className="block underline underline-offset-4" href="/plans">Review subscription options</Link>}
        {scope && <p className="text-sm text-muted-foreground">
          {library ? (full || !readable ? 'Saved Research' : 'Saved Research · Read-only')
            : 'Research history is unavailable right now.'}
        </p>}
        {library?.sessions.length === 0 && <p>No eligible saved sessions.</p>}
        {library?.sessions.map(session => (
          <details key={session.id} className="space-y-3 border-t pt-3 text-sm">
            <summary className="cursor-pointer break-words font-medium">{session.title}</summary>
            <p>Saved {session.updated.slice(0, 10)} UTC</p>
            {session.tags.length > 0 && <p>Tags · {session.tags.join(', ')}</p>}
            {session.projects.length > 0 && <p>Projects · {library.projects
              .filter(project => session.projects.includes(project.id))
              .map(project => project.name).join(', ')}</p>}
            <dl className="space-y-2">
              {steps.map(step => session.answers[step.key] && (
                <div key={step.key}>
                  <dt className="text-muted-foreground">{step.title}</dt>
                  <dd>{session.answers[step.key]}</dd>
                </div>
              ))}
            </dl>
          </details>
        ))}
      </article>
    </section>
  )
}
