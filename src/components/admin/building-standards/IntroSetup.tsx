'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, CircleCheck, CircleHelp, CircleX, ExternalLink, Info, Library, MonitorCheck, RefreshCw, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { AdminWorkspaceHeader, AdminWorkspaceLink } from '@/components/admin/layout/AdminWorkspaceHeader'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { label, resources } from '@/libraries/services/building-standards/catalog'
import { accessLabel, type compareAuthorities } from '@/libraries/services/building-standards/setup'

type Props = {
  entries: ReturnType<typeof compareAuthorities>
  children: ReactNode
}

type Assessment = Props['entries'][number]['website'] | 'browser'

const assessments = {
  '200': [CircleCheck, 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-300'],
  '403 blocked': [TriangleAlert, 'bg-orange-500/10 text-orange-800 dark:text-orange-300'],
  'confirmed unavailable': [CircleX, 'bg-red-500/10 text-red-800 dark:text-red-300'],
  unverified: [CircleHelp, 'bg-muted text-muted-foreground'],
  browser: [MonitorCheck, 'bg-yellow-500/15 text-yellow-900 dark:text-yellow-200'],
} as const

function AssessmentBadge({ result }: { result: Assessment }) {
  const [Icon, color] = assessments[result]
  return <span className={`inline-flex max-w-full items-center gap-1.5 rounded-md px-2 py-1 font-medium ${color}`}>
    <Icon className="size-4 shrink-0" aria-hidden />
    {result === 'browser' ? 'Browser verified' : accessLabel(result)}
  </span>
}

export default function IntroSetup({ entries, children }: Props) {
  const allButton = useRef<HTMLButtonElement>(null)
  const [filter, select] = useState('All')
  const [blockedOnly, setBlockedOnly] = useState(false)
  const conflicts = entries.filter(item => item.status === 'Conflict').length
  const matches = entries.filter(item => item.status === 'Matches').length
  const complete = matches === entries.length && entries.length > 0
  const StatusIcon = conflicts ? TriangleAlert : Info
  const blocked = entries.filter(item => item.restricted)
  const visible = entries.filter(item => (filter === 'All' || item.status === filter)
    && (!blockedOnly || blocked.includes(item)))
  useEffect(() => {
    function openGuide() {
      const target = document.getElementById(location.hash.slice(1))
      if (target instanceof HTMLDetailsElement && target.id.startsWith('building-standards-')) {
        target.open = true
        target.querySelector('summary')?.focus()
        target.scrollIntoView()
      }
    }
    openGuide()
    window.addEventListener('hashchange', openGuide)
    return () => window.removeEventListener('hashchange', openGuide)
  }, [])
  return <div className="flex h-full min-h-0 flex-col gap-2">
    <AdminWorkspaceHeader title="Building Standards Intro Setup" icon={BookOpen} showModuleAlbums={false}
      className="shrink-0" description="Review source evidence and compare the proposed directory with saved authorities.">
      <AdminWorkspaceLink href="/admin/building-standards/govinfo" icon={Library}>GovInfo Explorer</AdminWorkspaceLink>
      <Button size="sm" variant="outline" className="ml-auto h-7 text-xs" onClick={() => window.location.reload()}>
        <RefreshCw /> Refresh
      </Button>
    </AdminWorkspaceHeader>
    <div className="min-h-0 flex-1 overflow-y-auto text-sm [scrollbar-gutter:stable] [&_a:focus-visible]:outline-2 [&_a:focus-visible]:outline-offset-2 [&_a:focus-visible]:outline-ring">
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-3 pb-6 pr-1">
        <section className="grid gap-3 rounded-lg border bg-card p-4 md:grid-cols-2">
          <div className="space-y-2">
            <Badge variant="secondary">Super Admin · United States</Badge>
            <h2 className="text-lg font-semibold">Start With the Source</h2>
            <p>Identify the publisher, check the evidence and confirm which edition applies before offering design guidance. This page leaves Projects and Designs unchanged.</p>
          </div>
          <div className="min-w-0 rounded-md bg-muted/50 p-3">
            <h2 className="font-semibold">Saved directory · {matches} of {entries.length} match</h2>
            <progress className="my-2 w-full accent-primary" aria-label="Matching authorities" max={entries.length} value={matches} />
            <p>{entries.length - matches - conflicts} missing · {conflicts} conflicts</p>
            <p className="mt-1 text-xs text-muted-foreground">Compares keys, names and website URLs. Matching records still require source review.</p>
          </div>
        </section>
        <aside aria-label="Import status" className={'flex items-start gap-3 rounded-lg border p-3 ' +
          (conflicts ? 'border-amber-500/40 bg-amber-500/10 text-amber-900 dark:text-amber-200' : 'bg-muted/40')}>
          <StatusIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="space-y-1">
            <h2 className="font-semibold">{conflicts ? 'Resolve directory conflicts before importing' : complete ? 'All directory entries match' : 'Directory ready for manual import'}</h2>
            <p>{conflicts ? 'Compare the conflicting names, keys and websites in Authorities. The import will stop on a conflict.'
              : complete ? 'No directory import is needed for this database.'
              : 'The source review covers organization links only. Check the target database before running the SQL below.'}</p>
            <p className="text-xs">Refresh compares saved records only. No data API has been verified for these websites.</p>
          </div>
        </aside>
        <section className="grid min-w-0 grid-cols-1 gap-2">
          <h2 className="font-semibold">1. Learn how to evaluate a source</h2>
          <p className="text-xs text-muted-foreground">ThreeD Learn · Repository drafts for review</p>
          {children}
        </section>
        <section className="grid min-w-0 gap-2">
          <h2 className="font-semibold">2. Check the proposed authorities</h2>
          <p className="text-muted-foreground">January 1, 2027 · Node checked each website and reference separately. Browser checks appear below the links. Refresh only compares saved records.</p>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-muted/30 p-3">
            <fieldset className="min-w-0">
              <legend className="mb-1 text-xs font-medium">Saved directory</legend>
              <div className="flex flex-wrap gap-1">
                {[
                  'All',
                  'Missing',
                  'Conflict',
                  'Matches',
                ].map(value =>
                  <Button key={value} ref={value === 'All' ? allButton : undefined} className="h-7 text-xs [@media(pointer:coarse)]:min-h-11" size="sm" aria-pressed={filter === value}
                    variant={filter === value ? 'default' : 'outline'} onClick={() => select(value)}>{value}</Button>)}
              </div>
            </fieldset>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-xs font-medium">
              <input type="checkbox" className="size-4 accent-primary focus-visible:outline-2 focus-visible:outline-ring"
                checked={blockedOnly} onChange={event => setBlockedOnly(event.target.checked)} />
              Automated access restricted ({blocked.length})
            </label>
          </div>
          <p role="status" className="text-xs text-muted-foreground">Showing {visible.length} of {entries.length} authorities</p>
          <div className="grid min-w-0 grid-cols-1 gap-2 md:grid-cols-2">
            {visible.map(item => <article key={item.key} className="flex min-w-0 flex-col gap-2 rounded-lg border bg-card p-3 text-card-foreground">
              <div className="flex flex-wrap items-start justify-between gap-1">
                <h3 className="min-w-0 flex-1 font-medium">{item.name}</h3>
                <Badge variant={item.status === 'Conflict' ? 'destructive' : 'secondary'}>Directory · {item.status}</Badge>
              </div>
              <p className="text-xs text-muted-foreground">{item.key} · {item.topic}</p>
              <div className="mt-auto divide-y border-t text-xs">
                {[
                  {
                    title: 'Website',
                    url: item.url,
                    result: item.website,
                  },
                  {
                    title: 'Reference',
                    url: item.reference,
                    result: item.source,
                  },
                ].map(link => <div key={link.title} className="flex flex-wrap items-center justify-between gap-1 py-1.5">
                  <a href={link.url} target="_blank" rel="noreferrer" className="inline-flex min-h-7 items-center gap-1 underline underline-offset-4 [@media(pointer:coarse)]:min-h-11">
                    <span className="sr-only">{item.name} </span>
                    {link.title} · {new URL(link.url).hostname}
                    <ExternalLink className="size-3" aria-hidden />
                    <span className="sr-only"> (opens in new tab)</span>
                  </a>
                  <span className="min-w-0">
                    <AssessmentBadge result={link.result} />
                    {link.title === 'Website' && item.redirectedTo && <span className="block break-all">via {item.redirectedTo}</span>}
                  </span>
                </div>)}
                {item.browserVerifiedOn && <p className="flex flex-wrap items-center gap-2 pt-2">
                  <AssessmentBadge result="browser" /> Authority · {item.browserVerifiedOn}
                </p>}
                {item.key === 'us-ca-cbsc' && <div className="space-y-1 pt-2">
                  <p className="flex flex-wrap items-center gap-2"><AssessmentBadge result="browser" /> Codes reference · January 1, 2027</p>
                  <p>Node also reached the page. Curl and automated Edge received HTTP 403.</p>
                </div>}
                {item.key === 'us-aisc' && <div className="space-y-1 pt-2">
                  <p className="font-medium">AISC 360-22 · Link only</p>
                  <p>Manual confirmation · December 31, 2026. Downloading the free PDF requires a free AISC account. No document is stored here.</p>
                  <a href="https://www.aisc.org/aisc/publications/current-standards" target="_blank" rel="noreferrer"
                    className="inline-flex min-h-7 items-center gap-1 underline underline-offset-4 [@media(pointer:coarse)]:min-h-11">
                    AISC Current Standards
                    <ExternalLink className="size-3" aria-hidden />
                    <span className="sr-only"> (opens in new tab)</span>
                  </a>
                </div>}
                {item.key === 'us-ashrae' && <div className="space-y-1 pt-2">
                  <a href="https://osr.ashrae.org/default.aspx" target="_blank" rel="noreferrer"
                    className="inline-flex min-h-7 items-center gap-1 underline underline-offset-4 [@media(pointer:coarse)]:min-h-11">
                    ASHRAE Public Review Drafts
                    <ExternalLink className="size-3" aria-hidden />
                    <span className="sr-only"> (opens in new tab)</span>
                  </a>
                  <p className="text-muted-foreground">Proposals for comment only. Exclude drafts from adopted requirements.</p>
                </div>}
              </div>
            </article>)}
            {!visible.length && <div className="rounded-lg border p-3 md:col-span-2">
              No authorities match these filters.
              <Button variant="link" onClick={() => {
                select('All')
                setBlockedOnly(false)
                allButton.current?.focus()
              }}>Clear Filters</Button>
            </div>}
          </div>
        </section>
        <section className="grid min-w-0 grid-cols-1 gap-2 rounded-lg border bg-card p-4">
          <h2 className="font-semibold">3. Prepare the directory import</h2>
          <p>Keep a record of the reviewer, date, URL and evidence. Resolve conflicts in <Link className="underline" href="/admin/building-standards/authorities">Authorities</Link> before importing. Preserve existing records and their citations.</p>
          {!complete && !conflicts && <p>Run the directory SQL in Test first. Confirm {entries.length} rows, refresh Setup and check for exact matches before repeating in Production. Manual SQL bypasses App roles.</p>}
          <code className="break-all text-xs">docs/releases/sql/building-standards-authorities-v0.56.0.sql</code>
          <h2 className="mt-2 font-semibold">4. Build the catalog</h2>
          <p>Link a standard to its issuer. Review rights and publish the edition before reviewing dependent provisions or adoptions. Confirm jurisdiction, amendments and dates separately.</p>
          <nav aria-label="Catalog management" className="flex flex-wrap gap-2">
            {resources.map(resource => <Button key={resource} asChild variant="outline" size="sm">
              <Link href={'/admin/building-standards/' + resource}>{label(resource)}</Link>
            </Button>)}
          </nav>
        </section>
      </div>
    </div>
  </div>
}
