'use client'

import { useEffect, useState, type RefObject } from 'react'
import { Button } from '@/components/ui/button'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { planFor, reviewKey, type Saved } from '@/libraries/services/building-standards/plans'
import { loadSceneResearch } from '../building-standards/actions'
import { PlanDiscussion } from '../building-standards/PlanDiscussion'
import { DesignInspection } from '../projects/[projectId]/research/DesignInspection'

type Props = {
  projectId: number
  view: 'research' | 'inspection'
  blocked: RefObject<boolean>
  close: () => void
}

export default function SceneResearch({ projectId, view, blocked, close }: Props) {
  const [data, setData] = useState<Awaited<ReturnType<typeof loadSceneResearch>>>()
  const [attempt, retry] = useState(0)
  const [session, open] = useState<Saved | 'new'>()
  useEffect(() => {
    if (view !== 'research') return
    let active = true
    loadSceneResearch(projectId).catch(() => null).then(value => {
      if (active) setData(value)
    })
    return () => { active = false }
  }, [projectId, attempt, view])
  function refresh() {
    if (blocked.current) return
    open(undefined)
    setData(undefined)
    retry(n => n + 1)
  }
  if (view === 'inspection') return <>
    <DialogTitle>Building Standards</DialogTitle>
    <DialogDescription>Project #{projectId} · Saved geometry only</DialogDescription>
    <DesignInspection projectId={projectId} />
  </>
  if (session && data) return <PlanDiscussion projectId={projectId} sources={data.sources} blocked={blocked}
    initial={session === 'new' ? undefined : session} onExit={refresh} close={close} />
  return <>
    <DialogHeader className="pr-6 text-left">
      <DialogTitle>My Research</DialogTitle>
      <DialogDescription className="[overflow-wrap:anywhere]">
        {data ? data.project.name + ' · Private sessions for Project #' + projectId
          : data === null ? 'Research unavailable. Check Project and Module access.' : 'Loading linked sessions…'}
      </DialogDescription>
    </DialogHeader>
    {data === null && <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={refresh}>Retry</Button>
      <a className="text-sm underline underline-offset-4" href="/dashboard/account#research-history">Check Access and History</a>
    </div>}
    {data && <>
      {!data.sessions.length && <p className="text-sm">No research linked yet. Start a discussion and choose Save Progress to link it here.</p>}
      {data.sessions.map(item => {
        const count = planFor(item.answers, data.sources).tasks.filter(task => !item.reviewed.includes(reviewKey(task))).length
        return <article key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
          <div className="min-w-0 [overflow-wrap:anywhere]">
            <h3 className="font-semibold">{item.title}</h3>
            <p className="text-xs text-muted-foreground">{count} open · Saved {item.updated.slice(0, 10)}</p>
          </div>
          <Button variant="success" size="sm" onClick={() => open(item)}>Resume</Button>
        </article>
      })}
      <Button variant={data.sessions.length ? 'outline' : 'success'} onClick={() => open('new')}>Discuss My Plans</Button>
    </>}
  </>
}
